import { wireLabel, intrinsicArm } from '../wire_labels.js';
// ── Preamble constants and pure utilities for Erlang codegen ─────────────────

// What a file actor does for its classes in every wait: answer a read of one of its
// cells, make a call to one of its dependencies, and take note of a class waiting on
// a reply from the wire. `loop` is the wait to go back to.
const serveClasses = (loop) => `{bv_outer_get, OFrom_, OKey_, ORef_} -> bv_answer_outer_(OFrom_, OKey_, ORef_), ${loop};
        {bv_outer_sub, SFrom_, SKey_, SId_, SRef_} -> bv_answer_outer_sub_(SFrom_, SKey_, SId_, SRef_), ${loop};
        {bv_outer_unsub, UFrom_, UKey_, UId_} -> bv_answer_outer_unsub_(UFrom_, UKey_, UId_), ${loop};
        {bv_outer_op, PFrom_, PClass_, POp_, PPayload_, PRef_} -> bv_answer_outer_op_(PFrom_, PClass_, POp_, PPayload_, PRef_), ${loop};
        {bv_outer_post, CFrom_, CMsg_, CSilent_} -> bv_outer_post_(CFrom_, CMsg_, CSilent_), ${loop};
        {bv_await_line, WPid_, WTo_, WId_} -> bv_add_line_waiter_(WPid_, WTo_, WId_), ${loop};
        {bv_birth, BFrom_, BSel_, BEarly_, BRef_, BClass_, BChain_} -> bv_answer_birth_(BFrom_, BSel_, BEarly_, BRef_, BClass_, BChain_), ${loop};
        {bv_class_ext_rec, XSel_, XFrom_, XAs_, XInst_} -> bv_class_ext_rec_(XSel_, XFrom_, XAs_, XInst_), ${loop}`;

// A wait on something other than the wire. A line that comes meanwhile goes to the
// class waiting on it, or is kept for the file actor's own loop.
const asideLine = (loop) => `{io_reply, LRef_, LData_} -> bv_line_aside_(LRef_, LData_), ${loop}`;

// The runtime every module shares: functions that don't call back into an actor's
// module. Compiled once as brevity_rt; each generated module imports them.
const RUNTIME = `
%% ── Wire format helpers ─────────────────────────────────────────────────────
%% A typed value goes on the wire as a list (notes/positional-type-fields-
%% 2026-11-26.md): the positional values given (always a prefix), then the
%% named values given in one trailing map. A type with named fields reads a
%% trailing map as them. A positional field's key is its index among them
%% (<<"0">>, <<"1">>), so the leading run of such keys counts the positional
%% fields.
bv_pos_(Fields) -> bv_pos_(Fields, 0).
bv_pos_([F | Fs], I) ->
    case F =:= integer_to_binary(I) of
        true -> bv_pos_(Fs, I + 1);
        false -> I
    end;
bv_pos_([], I) -> I.
bv_to_wire(V, _Fields) when not is_map(V) -> V;
bv_to_wire(V, Fields) ->
    case maps:is_key(<<"__type">>, V) of
        false -> V;
        true ->
            {PosFs, NamedFs} = lists:split(bv_pos_(Fields), Fields),
            %% Absent is not null: a field holding null is sent as null, and only an absent one
            %% is left out, the positionals ending at the last that is present.
            Named = lists:foldl(fun(F, Acc) ->
                case maps:find(F, V) of
                    error -> Acc;
                    {ok, Val} -> Acc#{F => bv_wire_field_(Val)}
                end
            end, #{}, NamedFs),
            Kept = lists:reverse(lists:dropwhile(fun(F) -> not maps:is_key(F, V) end, lists:reverse(PosFs))),
            Present = [bv_wire_field_(maps:get(F, V, null)) || F <- Kept],
            %% A type of one positional field, with no named value, travels as that field's value,
            %% and named values alone, its positionals absent, as their map.
            case {map_size(Named), length(PosFs), Present} of
                {0, 1, [One]} -> One;
                {0, _, _} -> Present;
                {_, _, []} -> Named;
                _ -> Present ++ [Named]
            end
    end.
%% A field's value: a typed value in it, alone or in a List, goes in its own type's wire form.
bv_wire_field_(L) when is_list(L) -> [bv_wire_field_(X) || X <- L];
%% A Map as its [K, V] pairs, sorted by key: whole, as its field's type writes it.
bv_wire_field_({bv_map, _} = Map) -> [[K, bv_wire_field_(X)] || {K, X} <- brevity_map_entries(Map)];
bv_wire_field_(#{<<"__type">> := K} = M) ->
    case (bv_mod_()):bv_type_fields(K) of
        undefined -> M;
        Fs -> bv_to_wire(M, Fs)
    end;
bv_wire_field_(X) -> X.
%% A value as the wire takes it, by what it is (notes/typed-tree-2026-12-09.md decision 8): a term
%% in its type's form, a Tuple held as its pair as its entries, a List element by element; inside a
%% value, the same. Made where a reply leaves (handle_result), not where it's written.
%% A Map as its entries, [K, V] pairs sorted by key.
bv_out_({bv_map, _} = Map) -> [[K, bv_out_(X)] || {K, X} <- brevity_map_entries(Map)];
bv_out_(L) when is_list(L) -> [bv_out_(X) || X <- L];
bv_out_(#{<<"__type">> := _} = M) -> bv_wire_field_(M);
bv_out_({Pos, Named} = V) when is_list(Pos), is_list(Named) -> bv_out_(bv_object_wire(V));
bv_out_(M) when is_map(M) -> maps:map(fun(_, X) -> bv_out_(X) end, M);
bv_out_(X) -> X.
%% A typed value's wire list, split: its positional values and its named map.
%% A type with named fields (more fields than Pos) reads a trailing map as them.
bv_wire_split_([], _Pos, _NFields) -> {[], #{}};
bv_wire_split_(Payload, Pos, NFields) ->
    Last = lists:last(Payload),
    case NFields > Pos andalso is_map(Last) of
        true -> {lists:droplast(Payload), Last};
        false -> {Payload, #{}}
    end.

%% ── Reference-field invocation: op selector for a held address ──────────────
%% An address <<"#<alias member>">> names its member by its last token, and the
%% token is the op (#<x:p> → p, #<:@0> → @0); a bare address passes through.
%% Mirrors the JS/Rust bv_sel helper.
bv_sel_(Addr) when is_binary(Addr) ->
    L = byte_size(Addr),
    case Addr of
        <<"#<", _/binary>> when L >= 3 ->
            case binary:at(Addr, L - 1) of
                $> ->
                    case catch lists:last(bv_addr_split_(binary:part(Addr, 2, L - 3))) of
                        B_ when is_binary(B_) -> B_;
                        _ -> Addr
                    end;
                _ -> Addr
            end;
        _ -> Addr
    end;
bv_sel_(Addr) -> Addr.
%% A received message is malformed when its to or from holds an address value's
%% #<…>, or any of its ty tags does: those fields are bare. A segment .. is the file
%% system's, never an address's (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
bv_bad_address_(Msg) when is_map(Msg) ->
    bv_bracketed_(maps:get(<<"to">>, Msg, null)) orelse bv_bracketed_(maps:get(<<"fr">>, Msg, null))
        orelse bv_upward_(maps:get(<<"to">>, Msg, null)) orelse bv_upward_(maps:get(<<"fr">>, Msg, null))
        orelse bv_any_bracketed_(maps:get(<<"ty">>, Msg, null));
bv_bad_address_(_) -> false.
bv_upward_(A) when is_binary(A) -> lists:member(<<"..">>, binary:split(A, <<":">>, [global]));
bv_upward_(_) -> false.
bv_bracketed_(<<"#<", _/binary>>) -> true;
bv_bracketed_(_) -> false.
%% Whether a value is an actor to ask: one of ours (a pid), an address, or an actor held remotely,
%% by its tag (bv_dyn_); a function value is no actor.
bv_holds_actor_(V) when is_pid(V) -> true;
bv_holds_actor_({bv_dyn, _, [<<"%f">> | _]}) -> false;
bv_holds_actor_({bv_dyn, A, _}) -> bv_bracketed_(A);
bv_holds_actor_(V) -> bv_bracketed_(V).
bv_any_bracketed_(V) when is_binary(V) -> bv_bracketed_(V);
bv_any_bracketed_(V) when is_list(V) -> lists:any(fun bv_any_bracketed_/1, V);
bv_any_bracketed_(V) when is_map(V) -> lists:any(fun bv_any_bracketed_/1, maps:values(V));
bv_any_bracketed_(_) -> false.
%% An address value used as a to: the address without the #<…> that marks it.
bv_to_addr_({bv_dyn, A, _}) -> bv_to_addr_(A);
bv_to_addr_(<<"#<", _/binary>> = A) when byte_size(A) >= 3 ->
    case binary:at(A, byte_size(A) - 1) of $> -> binary:part(A, 2, byte_size(A) - 3); _ -> A end;
bv_to_addr_(A) -> A.
%% A write: \`$set\` or \`$update\` replies with the address it wrote (#<:c>, #<:[k]>), typed
%% as a ref to what was written (*Integer); \`$set.\` and \`$update.\` are the same write with
%% nothing said back (notes/writes-are-one-way-2026-12-07.md). The message as it is run, and
%% none, quiet or {reply, Address, Tag}.
bv_write_in_(M) ->
    Op_ = case maps:get(<<"op">>, M, null) of O_ when is_binary(O_) -> O_; L_ when is_list(L_), L_ =/= [] -> lists:last(L_); _ -> null end,
    case Op_ of
        <<"$set.">> -> {(bv_write_op_(M, <<"$set">>))#{<<"_quiet">> => true}, quiet};
        <<"$update.">> -> {(bv_write_op_(M, <<"$update">>))#{<<"_quiet">> => true}, quiet};
        W_ when W_ =:= <<"$set">>; W_ =:= <<"$update">> ->
            At_ = case maps:get(<<"to">>, M, null) of T_ when is_binary(T_), T_ =/= <<>> -> T_; _ -> <<":">> end,
            Tag_ = case maps:get(<<"ty">>, M, null) of G_ when is_binary(G_) -> G_; _ -> <<"Anything">> end,
            {M, {reply, <<"#<", At_/binary, ">">>, <<"*", Tag_/binary>>}};
        _ -> {M, none}
    end.
bv_write_op_(M, Op) ->
    case maps:get(<<"op">>, M) of
        O_ when is_binary(O_) -> M#{<<"op">> => Op};
        L_ -> M#{<<"op">> => lists:droplast(L_) ++ [Op]}
    end.
%% A write's result as it is answered: nothing for a quiet one, its address for one that replies.
bv_write_result_(quiet, _) -> {ok, null, null};
bv_write_result_({reply, A_, T_}, {ok, _, _}) -> {ok, A_, T_};
bv_write_result_(_, R) -> R.
%% The key an op dispatches on. An intrinsic ($set, $new, $sub, …) names
%% its cell, class or function as the last token of to, relative to us:
%% {<<"$set">>, <<"val">>}. One with no target, and any other op, is its name.
%% Its target is a lambda's arm when to is the lambda's address (:g:@0).
bv_op_key_(<<"$", _/binary>> = Op, To) ->
    case bv_lambda_op_(<<>>, bv_local_addr_(To), nomatch) of
        nomatch -> case extract_to_selector_(To) of nomatch -> Op; T_ -> {Op, T_} end;
        A_ -> {Op, A_}
    end;
%% A request to a lambda's address (:g:@0) runs the arm that answers it.
bv_op_key_(Op, To) -> bv_lambda_op_(<<>>, bv_local_addr_(To), Op).
%% An entry's address (:[k], :~[k], :#[k]): \`$get\` runs the actor's [...] handler and
%% \`$set\` its set [...], the key (the token's text) first. Anything else is as it came.
bv_entry_op_({Op, <<"~[", R/binary>>}, M, P) -> bv_entry_op_(Op, <<"~">>, <<"[", R/binary>>, M, P);
bv_entry_op_({Op, <<"#[", R/binary>>}, M, P) -> bv_entry_op_(Op, <<"#">>, <<"[", R/binary>>, M, P);
bv_entry_op_({Op, <<"[", _/binary>> = T}, M, P) -> bv_entry_op_(Op, <<>>, T, M, P);
bv_entry_op_(OpName, M, P) -> {OpName, M, P}.
bv_entry_op_(SubOp, Sigil, T, M, P) when (SubOp =:= <<"$sub">> orelse SubOp =:= <<"$sub.">>), byte_size(T) >= 2 ->
    %% \`$sub\` (or \`$sub.\`): a subscription to the [...] handler for this key; set [...] tells it.
    case binary:last(T) of
        $] ->
            Key = binary:part(T, 1, byte_size(T) - 2),
            Name = <<Sigil/binary, "at__">>,
            {{SubOp, Name}, M#{<<"op">> => [[Key], SubOp], <<"ty">> => <<"Text">>}, [Key]};
        _ -> {{SubOp, <<Sigil/binary, T/binary>>}, M, P}
    end;
bv_entry_op_(<<"$unsub">>, Sigil, T, M, P) when byte_size(T) >= 2 ->
    %% \`$unsub\`: the end of that subscription, the one at this key.
    case binary:last(T) of
        $] -> {{<<"$unsub">>, <<Sigil/binary, "at__">>}, M#{<<"_key">> => binary:part(T, 1, byte_size(T) - 2)}, P};
        _ -> {{<<"$unsub">>, <<Sigil/binary, T/binary>>}, M, P}
    end;
bv_entry_op_(Op, Sigil, T, M, P) when (Op =:= <<"$get">> orelse Op =:= <<"$set">>), byte_size(T) >= 2 ->
    case binary:last(T) of
        $] ->
            Key = binary:part(T, 1, byte_size(T) - 2),
            Name = case Op of <<"$get">> -> <<"at__">>; _ -> <<"set_at__!">> end,
            %% The key first, then the args: the key alone is one value.
            Args = case P of L_ when is_list(L_) -> L_; _ -> [] end,
            Tys = case bv_arg_tags_(Args, maps:get(<<"ty">>, M, null)) of T0 when is_list(T0) -> T0; _ -> [] end,
            case Args of
                [] -> {<<Sigil/binary, Name/binary>>, M#{<<"ty">> => <<"Text">>}, [Key]};
                _ -> {<<Sigil/binary, Name/binary>>, M#{<<"ty">> => [<<"Text">> | Tys]}, [Key | Args]}
            end;
        _ -> {{Op, <<Sigil/binary, T/binary>>}, M, P}
    end;
bv_entry_op_(Op, Sigil, T, M, P) -> {{Op, <<Sigil/binary, T/binary>>}, M, P}.
%% An entry's token, the key in brackets, quoted when it holds a colon or starts with '.
bv_entry_token_(Key) ->
    T = <<"[", (bv_str(Key))/binary, "]">>,
    case binary:match(T, <<":">>) of
        nomatch -> T;
        _ -> <<"'", (binary:replace(T, <<"'">>, <<"''">>, [global]))/binary, "'">>
    end.
%% An entry's handler that isn't there, or isn't open to the sender: the intrinsic's.
bv_entry_ex_({error, E}, {Op, _}) when is_binary(E) ->
    case binary:match(E, <<"at__">>) of nomatch -> {error, E}; _ -> {error, Op} end;
bv_entry_ex_(R, _) -> R.
bv_lambda_op_(Class, At, Op) -> case (bv_mod_()):bv_lambda_arm_(Class, At) of nomatch -> Op; A_ -> A_ end.
%% A to's tokens inside us, as a relative address: :g:@0.
bv_local_addr_(To) when is_binary(To) ->
    case catch bv_addr_split_(To) of
        [self | T_] -> bv_rel_addr_(T_);
        T_ when is_list(T_) -> bv_rel_addr_(T_);
        _ -> <<>>
    end;
bv_local_addr_(_) -> <<>>.
bv_rel_addr_(Toks) -> iolist_to_binary([[<<":">>, T] || T <- Toks, is_binary(T)]).
%% The same, for a to that reached an actor we published at Addr: the target
%% is what follows Addr.
bv_op_key_under_(<<"$", _/binary>> = Op, To, Addr) ->
    Toks_ = case catch bv_addr_split_(To) of [self | T_] -> T_; T_ when is_list(T_) -> T_; _ -> [] end,
    ATs_ = bv_addr_split_(Addr),
    N_ = length(ATs_),
    case lists:nthtail(min(N_, length(Toks_)), Toks_) of
        [] -> Op;
        Rest_ ->
            Class_ = case N_ >= 2 of true -> bv_class_key_(lists:nth(N_ - 1, ATs_)); false -> <<>> end,
            case bv_lambda_op_(Class_, bv_rel_addr_(Rest_), nomatch) of nomatch -> {Op, lists:last(Rest_)}; A_ -> {Op, A_} end
    end;
%% A lambda of the instance at Addr: its class's arm for what follows Addr.
bv_op_key_under_(Op, To, Addr) ->
    Toks_ = case catch bv_addr_split_(To) of [self | T_] -> T_; T_ when is_list(T_) -> T_; _ -> [] end,
    ATs_ = bv_addr_split_(Addr),
    N_ = length(ATs_),
    case N_ >= 2 andalso length(Toks_) > N_ of
        true -> bv_lambda_op_(bv_class_key_(lists:nth(N_ - 1, ATs_)), bv_rel_addr_(lists:nthtail(N_, Toks_)), Op);
        false -> Op
    end.
%% The class an instance token names: ~Box, #Box or Box, as its module knows it, box.
bv_class_key_(<<C, R/binary>>) when C =:= $~; C =:= $#; C =:= $@ -> bv_class_key_(R);
bv_class_key_(T) when is_binary(T) -> string:lowercase(T);
bv_class_key_(_) -> <<>>.
%% The op an ex names: an intrinsic by itself, without its target.
bv_ex_key_({Op, _}) -> Op;
bv_ex_key_(Op) -> Op.

%% ── Wire address tokens (mirrors src/codegen/wire_tokens.js) ───────────────
%% Tokens separated by colons; '…' quotes a token with a colon or a leading ',
%% '' is one ' inside quotes. A leading : is self (the atom self), and a bare :
%% is self alone. See notes/wire-colon-separator-2026-11-14.md.
bv_addr_split_(<<>>) -> [];
bv_addr_split_(<<":">>) -> [self];
bv_addr_split_(<<":", R/binary>>) -> [self | bv_addr_split_(R, [])];
bv_addr_split_(A) -> bv_addr_split_(A, []).
bv_addr_split_(<<$', R/binary>>, Acc) ->
    {T, R2} = bv_addr_unquote_(R, <<>>),
    bv_addr_split_next_(R2, [T | Acc]);
bv_addr_split_(A, Acc) ->
    {T, R2} = case binary:match(A, <<":">>) of
        nomatch -> {A, <<>>};
        {P, _} -> {binary:part(A, 0, P), binary:part(A, P, byte_size(A) - P)}
    end,
    bv_addr_split_next_(R2, [T | Acc]).
bv_addr_split_next_(<<>>, Acc) -> lists:reverse(Acc);
bv_addr_split_next_(<<":", R/binary>>, Acc) when R =/= <<>> -> bv_addr_split_(R, Acc).
bv_addr_unquote_(<<$', $', R/binary>>, Acc) -> bv_addr_unquote_(R, <<Acc/binary, $'>>);
bv_addr_unquote_(<<$', R/binary>>, Acc) -> {Acc, R};
bv_addr_unquote_(<<C, R/binary>>, Acc) -> bv_addr_unquote_(R, <<Acc/binary, C>>).
bv_addr_quote_(self) -> <<>>;
bv_addr_quote_(T) ->
    case T =:= <<>> orelse binary:match(T, <<":">>) =/= nomatch orelse binary:first(T) =:= $' of
        true -> <<$', (binary:replace(T, <<"'">>, <<"''">>, [global]))/binary, $'>>;
        false -> T
    end.
bv_addr_join_([self | Ts]) -> iolist_to_binary([<<":">>, lists:join(<<":">>, [bv_addr_quote_(T) || T <- Ts])]);
bv_addr_join_(Ts) -> iolist_to_binary(lists:join(<<":">>, [bv_addr_quote_(T) || T <- Ts])).
%% A relative address one hop up, under the child Name: :x → :Name:x, : → :Name.
bv_addr_under_(<<":">>, Name) -> <<":", Name/binary>>;
bv_addr_under_(<<":", _/binary>> = A, Name) -> <<":", Name/binary, A/binary>>;
bv_addr_under_(A, _) -> A.
bv_under_once_(Inner, Name) ->
    P_ = <<":", Name/binary, ":">>,
    N_ = byte_size(P_),
    case Inner of <<P_:N_/binary, _/binary>> -> Inner; _ -> bv_addr_under_(Inner, Name) end.
%% Every #<…> in a value, its relative addresses under the child Name.
bv_under_payload_(B, Name) when is_binary(B) -> case binary:match(B, <<"#<">>) of nomatch -> B; _ -> bv_under_bracketed_(B, Name, <<>>) end;
bv_under_payload_(L, Name) when is_list(L) -> [bv_under_payload_(X, Name) || X <- L];
bv_under_payload_(M, Name) when is_map(M) -> maps:map(fun(_, X) -> bv_under_payload_(X, Name) end, M);
bv_under_payload_(V, _) -> V.
%% Escapes stay as they are: \\> and \\\\ inside the brackets, \\#< and \\\\ outside
%% (notes/address-delimiter-change-plan-2026-04-23.md).
bv_under_bracketed_(<<>>, _, Acc) -> Acc;
bv_under_bracketed_(<<$\\\\, C, R/binary>>, Name, Acc) -> bv_under_bracketed_(R, Name, <<Acc/binary, $\\\\, C>>);
bv_under_bracketed_(<<"#<", R/binary>> = B, Name, Acc) ->
    case bv_bracket_close_(R, <<>>) of
        %% One the child wrote at its root path (\`#<:Box:1:~x>\`, a function of its own) is under it already.
        {Inner_, After_} -> bv_under_bracketed_(After_, Name, <<Acc/binary, "#<", (bv_under_once_(Inner_, Name))/binary, ">">>);
        none -> <<Acc/binary, B/binary>>
    end;
bv_under_bracketed_(<<C, R/binary>>, Name, Acc) -> bv_under_bracketed_(R, Name, <<Acc/binary, C>>).
bv_bracket_close_(<<$\\\\, C, R/binary>>, Acc) -> bv_bracket_close_(R, <<Acc/binary, $\\\\, C>>);
bv_bracket_close_(<<$>, R/binary>>, Acc) -> {Acc, R};
bv_bracket_close_(<<C, R/binary>>, Acc) -> bv_bracket_close_(R, <<Acc/binary, C>>);
bv_bracket_close_(<<>>, _) -> none.

%% ── Integer exponentiation ──────────────────────────────────────────────────
bv_pow(_, 0) -> 1;
bv_pow(Base, Exp) when Exp > 0 ->
    bv_pow(Base, Exp, 1).
bv_pow(_, 0, Acc) -> Acc;
bv_pow(Base, Exp, Acc) when Exp rem 2 =:= 0 ->
    bv_pow(Base * Base, Exp div 2, Acc);
bv_pow(Base, Exp, Acc) ->
    bv_pow(Base, Exp - 1, Acc * Base).

%% ── Float helpers ──────────────────────────────────────────────────────
%% A Blob is its bytes, read as itself: as Text, its UTF-8 where they are; as Blob, itself.
bv_as({bv_dyn, _, <<"Blob">>} = W, D, Name) when D =:= <<"Text">>; D =:= <<"Blob">> ->
    case bv_as_try(W, D) of
        {ok, R_} -> R_;
        no -> error({bv_as, <<"as ", Name/binary, ": got Blob">>})
    end;
%% A value held with what it is (bv_dyn_) is that value, where a type says what it is; in a union
%% naming its tag, it stays held so, as the union says nothing of what it is.
bv_as({bv_dyn, _, _} = W, <<"Anything">>, _) -> W;
bv_as({bv_dyn, V, T} = W, D, Name) ->
    case D of
        {u, Ms} when is_list(Ms) -> case lists:member(T, Ms) of true -> W; false -> bv_as(V, D, Name) end;
        _ -> bv_as(V, D, Name)
    end;
bv_as(V0, D, Name) ->
    V = case V0 of
        {[Only_], []} -> Only_;
        %% Named values alone, as the fields a type reads.
        {[], [_ | _] = M0_} -> maps:from_list(M0_);
        {P0_, []} when is_list(P0_) -> P0_;
        _ -> V0
    end,
    case bv_as_try(V, D) of
        {ok, R_} -> R_;
        no -> case bv_as_field_(V, D) of
            {ok, F_} -> F_;
            no -> error({bv_as, <<"as ", Name/binary, ": got ", (bv_as_shown(bv_as_kind(V)))/binary>>})
        end
    end.
%% (x) = v: v holds one positional value and nothing else, or the destructure fails.
bv_sole([V], _, _) -> V;
bv_sole(Pos, _, Name) -> error({bv_as, iolist_to_binary([<<"Arity mismatch: ("/utf8>>, Name, <<") = … takes one positional value, and got "/utf8>>, integer_to_binary(case Pos of L when is_list(L) -> length(L); _ -> 0 end)])}).
%% A destructure's slot: past the positionals' end, or a field it doesn't hold, fails naming it.
%% Without a \`...\` (Exact), the value holds no more than the destructure's N slots.
bv_pos_at_(Pos, _, _, N, true) when is_list(Pos), length(Pos) > N -> error({bv_as, iolist_to_binary([<<"Arity mismatch: the destructure takes ">>, integer_to_binary(N), <<" positional values, and got ">>, integer_to_binary(length(Pos))])});
bv_pos_at_(Pos, I, _, _, _) when is_list(Pos), length(Pos) >= I -> lists:nth(I, Pos);
bv_pos_at_(Pos, _, Name, N, _) -> error({bv_as, iolist_to_binary([<<"Arity mismatch: '">>, Name, <<"': the destructure got ">>, integer_to_binary(case Pos of L when is_list(L) -> length(L); _ -> 0 end), <<" values for ">>, integer_to_binary(N)])}).
bv_named_at_(Named, Key, Name) when is_list(Named) ->
    case bv_kw_find_(Key, Named) of
        {ok, V} -> V;
        error -> error({bv_as, iolist_to_binary([<<"'">>, bv_bound_name_(Name), <<"': no field ">>, Key, <<" to destructure">>])})
    end;
bv_named_at_(_, Key, Name) -> error({bv_as, iolist_to_binary([<<"'">>, bv_bound_name_(Name), <<"': no field ">>, Key, <<" to destructure">>])}).
%% A declared type's value that isn't a D: its first positional field, if that is one.
bv_as_field_(#{<<"__type">> := _, <<"0">> := F}, D) -> bv_as_try(F, D);
bv_as_field_(_, _) -> no.
%% A value in a slot of Anything or a union, held with what it is (bv_dyn_): its tag.
bv_as_kind({bv_dyn, _, T}) -> T;
bv_as_kind(null) -> <<"null">>;
bv_as_kind(true) -> <<"Boolean">>;
bv_as_kind(false) -> <<"Boolean">>;
bv_as_kind(V) when is_integer(V) -> <<"Integer">>;
bv_as_kind(V) when is_float(V) -> <<"Float">>;
bv_as_kind(V) when is_binary(V) -> <<"Text">>;
bv_as_kind({bv_decimal, _, _}) -> <<"Decimal">>;
bv_as_kind(V) when is_list(V) -> <<"List">>;
bv_as_kind({bv_map, _}) -> <<"Map">>;
bv_as_kind(#{<<"__type">> := T}) -> T;
%% An actor held as itself.
bv_as_kind(V) when is_pid(V) -> <<"*">>;
%% A tuple has no kind: its tag is its slots' (bv_ty_of).
bv_as_kind(_) -> undefined.
%% The tag of a value of no kind: a tuple's named slots, each its own.
bv_kind_ty_(undefined, V) when is_map(V) -> maps:map(fun(_, X) -> bv_ty_of(X, []) end, V);
bv_kind_ty_(K, _) -> K.
%% A value bound to a slot of Anything or a union, where its type says nothing of what it is
%% (notes/typed-tree-target-values-2026-12-15.md): a binary that is an actor's address, a Blob or
%% a function value held with its tag, never taken for a Text. Its tag is the message's (an arg
%% from the wire) or its type's (an arg of ours).
%% By its tag alone: a type's value is its map by here, so a binary tagged as no type of ours
%% (\`*\`, a class's tag) is an actor's address.
bv_dyn_(V, T) when is_binary(V), is_binary(T), T =/= <<"Text">>, T =/= <<"Anything">>, T =/= <<"null">>, T =/= <<"Type">> ->
    case T =:= <<"Blob">> orelse (bv_mod_()):bv_type_name(T) =:= undefined of
        true -> {bv_dyn, V, T};
        false -> V
    end;
bv_dyn_(V, [<<"%f">> | _] = T) when is_binary(V) -> {bv_dyn, V, T};
bv_dyn_(V, _) -> V.
%% The value itself, where a type says what it is.
bv_undyn_({bv_dyn, V, _}) -> V;
bv_undyn_(V) -> V.
%% A Blob, its bytes held as one (notes/typed-tree-values-held-2026-12-15.md), never taken for a
%% Text; a List of them, each.
bv_blob_(B) when is_binary(B) -> {bv_dyn, B, <<"Blob">>};
bv_blob_(L) when is_list(L) -> [bv_blob_(X) || X <- L];
bv_blob_(V) -> V.
%% A kind as an error names it: a tuple is a form, not a type.
bv_as_shown(undefined) -> <<"a tuple">>;
bv_as_shown(K) -> K.
bv_as_try(V, <<"Integer">>) when is_integer(V) -> {ok, V};
bv_as_try(V, <<"Integer">>) when is_float(V) -> case V == trunc(V) of true -> {ok, trunc(V)}; false -> no end;
bv_as_try({bv_decimal, C, S}, <<"Integer">>) ->
    F = bv_as_pow10(S),
    case C rem F of 0 -> {ok, C div F}; _ -> no end;
bv_as_try(V, <<"Float">>) when is_float(V) -> {ok, V};
bv_as_try(V, <<"Float">>) when is_integer(V) -> {ok, float(V)};
bv_as_try({bv_decimal, _, _} = V, <<"Float">>) -> {ok, bv_dec_to_float(V)};
bv_as_try({bv_decimal, _, _} = V, <<"Decimal">>) -> {ok, V};
bv_as_try(V, <<"Decimal">>) when is_number(V) -> {ok, bv_dec_from_number(V)};
bv_as_try(V, <<"Text">>) when is_binary(V) ->
    case unicode:characters_to_binary(V) of B when is_binary(B) -> {ok, V}; _ -> no end;
bv_as_try({bv_dyn, B, <<"Blob">>}, <<"Text">>) ->
    case unicode:characters_to_binary(B) of R_ when is_binary(R_) -> {ok, B}; _ -> no end;
bv_as_try({bv_dyn, _, <<"Blob">>} = V, <<"Blob">>) -> {ok, V};
bv_as_try(V, <<"Blob">>) when is_binary(V) -> {ok, bv_blob_(V)};
bv_as_try(V, <<"Boolean">>) when is_boolean(V) -> {ok, V};
bv_as_try(null, <<"null">>) -> {ok, null};
%% Any value but null.
bv_as_try(null, <<"Anything">>) -> no;
bv_as_try(V, <<"Anything">>) -> {ok, V};
bv_as_try(V, {u, Ms}) ->
    Kind = bv_as_kind(V),
    case lists:member(Kind, Ms) of
        true -> bv_as_try(V, Kind);
        false -> bv_as_first(V, Ms)
    end;
bv_as_try(V, {l, none}) when is_list(V) -> {ok, V};
bv_as_try(V, {l, E}) when is_list(V) ->
    Rs = [bv_as_try(X, E) || X <- V],
    case lists:member(no, Rs) of
        true -> no;
        false -> {ok, [R || {ok, R} <- Rs]}
    end;
bv_as_try(V, {t, Name, Fields}) when is_map(V) -> bv_as_fields(V, Name, Fields);
%% A term is its map in the process: any other value is none.
bv_as_try(_, {t, _, _}) -> no;
bv_as_try(_, _) -> no.
bv_as_first(_, []) -> no;
bv_as_first(V, [M | Ms]) ->
    case bv_as_try(V, M) of
        {ok, _} = R -> R;
        no -> bv_as_first(V, Ms)
    end.
bv_as_fields(Src, Name, Fields) ->
    lists:foldl(fun
        (_, no) -> no;
        ({K, FD, Opt, Dflt}, {ok, Acc}) ->
            %% An optional field omitted, or null, takes its default where it has one.
            Found = case {maps:find(K, Src), Dflt} of
                {error, {dflt, D}} when Opt -> {ok, D};
                {{ok, null}, {dflt, D}} when Opt -> {ok, D};
                {F, _} -> F
            end,
            case Found of
                {ok, null} when Opt -> {ok, Acc};
                error when Opt -> {ok, Acc};
                error -> no;
                {ok, X} when FD =:= none -> {ok, Acc#{K => X}};
                {ok, X} ->
                    case bv_as_try(X, FD) of
                        {ok, R} -> {ok, Acc#{K => R}};
                        no -> no
                    end
            end
    end, {ok, #{<<"__type">> => Name}}, Fields).
bv_as_pow10(0) -> 1;
bv_as_pow10(N) -> 10 * bv_as_pow10(N - 1).
bv_to_float(V) when is_float(V) -> V;
bv_to_float(V) when is_integer(V) -> float(V).
%% A hydrated cell's value as its type holds it: a number by its kind, a Blob's base64 as its bytes.
bv_hydrate_(V, <<"Blob">>) when is_binary(V) -> bv_blob_(base64:decode(V));
bv_hydrate_(V, <<"Float">>) when is_integer(V) -> float(V);
bv_hydrate_({bv_decimal, _, _} = V, <<"Float">>) -> bv_dec_to_float(V);
bv_hydrate_(V, <<"Decimal">>) when is_number(V) -> bv_dec_from_number(V);
bv_hydrate_(V, _) -> V.
%% A captured cell's value as its state holds it: a Blob's bytes as their base64.
bv_capture_({bv_dyn, B, <<"Blob">>}, <<"Blob">>) -> base64:encode(B);
bv_capture_(B, <<"Blob">>) when is_binary(B) -> base64:encode(B);
bv_capture_(V, _) -> V.

%% A Text's number (Math.to_float, Math.to_integer of a Text): its digits, spaces around them
%% dropped; an Integer's are read whole, a Float's truncated toward zero for an Integer.
bv_text_to_float_(T) ->
    S = string:trim(T),
    try binary_to_float(S) catch error:badarg -> float(binary_to_integer(S)) end.
bv_text_to_int_(T) ->
    S = string:trim(T),
    try binary_to_integer(S) catch error:badarg -> trunc(binary_to_float(S)) end.
%% A function's own cells (src/codegen/own_cells.js): what their keys held as it started, put
%% back as it ends.
bv_cells_save_(Keys) -> [{K, get(K)} || K <- Keys].
bv_cells_restore_(Saved) ->
    lists:foreach(fun({K, undefined}) -> erase(K); ({K, V}) -> put(K, V) end, Saved).
%% Math.to_integer, Math.to_float of a value whose type is known only as it runs.
bv_math_to_int_(V) when is_integer(V) -> V;
bv_math_to_int_(V) when is_float(V) -> trunc(V);
bv_math_to_int_(V) when is_binary(V) -> bv_text_to_int_(V);
bv_math_to_int_({bv_decimal, _, _} = V) -> bv_dec_to_int(V).
bv_math_to_float_(V) when is_float(V) -> V;
bv_math_to_float_(V) when is_integer(V) -> float(V);
bv_math_to_float_(V) when is_binary(V) -> bv_text_to_float_(V);
bv_math_to_float_({bv_decimal, _, _} = V) -> bv_dec_to_float(V).

bv_float_rem(A, B) ->
    math:fmod(A, B).

%% Generic / — types unknown at codegen, dispatch by runtime tag using the
%% same promotion rule as the static path: Float > Decimal > Integer.
bv_div(A, B) when is_float(A); is_float(B) -> bv_to_float(A) / bv_to_float(B);
bv_div({bv_decimal, _, _} = A, B) -> bv_dec_op(A, '/', B);
bv_div(A, {bv_decimal, _, _} = B) -> bv_dec_op(A, '/', B);
bv_div(A, B) when is_integer(A), is_integer(B) -> A div B.

%% Generic arithmetic/comparison — an operand typed Anything (an untyped param
%% of a generic function) only reveals its numeric kind at runtime. Two Texts
%% under + join; arithmetic on any other non-number fails (badarith).
bv_num_op(A, '+', B) when is_binary(A), is_binary(B) -> <<A/binary, B/binary>>;
bv_num_op({bv_decimal, _, _} = A, Op, B) -> bv_dec_op(A, Op, B);
bv_num_op(A, Op, {bv_decimal, _, _} = B) -> bv_dec_op(A, Op, B);
bv_num_op(A, '/', B) -> bv_div(A, B);
bv_num_op(A, '%', B) when is_integer(A), is_integer(B) -> A rem B;
bv_num_op(A, '%', B) -> bv_float_rem(bv_to_float(A), bv_to_float(B));
bv_num_op(A, '**', B) when is_integer(A), is_integer(B) -> bv_pow(A, B);
bv_num_op(A, '**', B) -> math:pow(bv_to_float(A), bv_to_float(B));
bv_num_op(A, '+', B) -> A + B;
bv_num_op(A, '-', B) -> A - B;
bv_num_op(A, '*', B) -> A * B;
bv_num_op(A, '===', B) -> A == B;
bv_num_op(A, '!==', B) -> A /= B;
bv_num_op(A, '>', B) -> A > B;
bv_num_op(A, '<', B) -> A < B;
bv_num_op(A, '>=', B) -> A >= B;
bv_num_op(A, '<=', B) -> A =< B.

bv_dec_to_float({bv_decimal, C, S}) ->
    C / math:pow(10, S).

bv_dec_to_int({bv_decimal, C, 0}) -> C;
bv_dec_to_int({bv_decimal, C, S}) ->
    D = bv_pow(10, S),
    case C >= 0 of true -> C div D; false -> -((-C) div D) end.

%% ── Math helpers ───────────────────────────────────────────────────────
bv_math_ceil(X) ->
    T = trunc(X),
    case X > 0 andalso X > float(T) of true -> T + 1; false -> T end.

bv_math_floor(X) ->
    T = trunc(X),
    case X < 0 andalso X < float(T) of true -> T - 1; false -> T end.

bv_sign(X) when X > 0 -> 1;
bv_sign(X) when X < 0 -> -1;
bv_sign(_) -> 0.

bv_dec_abs({bv_decimal, C, S}) -> {bv_decimal, abs(C), S}.
bv_dec_sign({bv_decimal, C, _S}) when C > 0 -> 1;
bv_dec_sign({bv_decimal, C, _S}) when C < 0 -> -1;
bv_dec_sign({bv_decimal, _, _}) -> 0.
bv_dec_min(A, B) -> case bv_dec_op(A, '<', B) of true -> A; false -> B end.
bv_dec_max(A, B) -> case bv_dec_op(A, '>', B) of true -> A; false -> B end.

bv_dec_divide({bv_decimal, AC, AS}, {bv_decimal, _BC, BS}, Prec) ->
    Needed = Prec + BS - AS,
    Num = if Needed > 0 -> AC * bv_pow(10, Needed); Needed < 0 -> AC div bv_pow(10, -Needed); true -> AC end,
    RC = Num div _BC,
    {bv_decimal, RC, Prec}.

%% ── Decimal arithmetic ──────────────────────────────────────────────────
%% Representation: {bv_decimal, Coefficient :: integer(), Scale :: non_neg_integer()}
%% e.g. 3.14 = {bv_decimal, 314, 2}

bv_dec_from_number(V) when is_integer(V) -> {bv_decimal, V, 0};
bv_dec_from_number(V) when is_float(V) ->
    S = float_to_binary(V, [short]),
    case binary:match(S, <<".">>) of
        nomatch -> {bv_decimal, round(V), 0};
        {Pos, _} ->
            Frac = byte_size(S) - Pos - 1,
            IntPart = binary:part(S, 0, Pos),
            FracPart = binary:part(S, Pos + 1, Frac),
            Coeff = binary_to_integer(<<IntPart/binary, FracPart/binary>>),
            {bv_decimal, Coeff, Frac}
    end;
bv_dec_from_number({bv_decimal, C, S}) -> {bv_decimal, C, S}.

bv_dec_to_number({bv_decimal, C, 0}) -> C;
bv_dec_to_number({bv_decimal, C, S}) ->
    %% Strip trailing zeros first
    {C2, S2} = bv_dec_strip_zeros(C, S),
    case S2 of
        0 -> C2;
        _ ->
            Sign = case C2 < 0 of true -> <<"-">>; false -> <<>> end,
            Abs = abs(C2),
            AbsStr = integer_to_binary(Abs),
            Len = byte_size(AbsStr),
            FloatStr = if
                S2 >= Len ->
                    Zeros = binary:copy(<<"0">>, S2 - Len),
                    <<Sign/binary, "0.", Zeros/binary, AbsStr/binary>>;
                true ->
                    IntPart = binary:part(AbsStr, 0, Len - S2),
                    FracPart = binary:part(AbsStr, Len - S2, S2),
                    <<Sign/binary, IntPart/binary, ".", FracPart/binary>>
            end,
            binary_to_float(FloatStr)
    end.

bv_dec_to_iodata(C, 0) -> integer_to_binary(C);
bv_dec_to_iodata(C, S) ->
    Sign = case C < 0 of true -> <<"-">>; false -> <<>> end,
    Abs = abs(C),
    AbsStr = integer_to_binary(Abs),
    Len = byte_size(AbsStr),
    if
        S >= Len ->
            Zeros = binary:copy(<<"0">>, S - Len),
            <<Sign/binary, "0.", Zeros/binary, AbsStr/binary>>;
        true ->
            IntPart = binary:part(AbsStr, 0, Len - S),
            FracPart = binary:part(AbsStr, Len - S, S),
            <<Sign/binary, IntPart/binary, ".", FracPart/binary>>
    end.

bv_dec_align({bv_decimal, C1, S1}, {bv_decimal, C2, S2}) when S1 =:= S2 -> {C1, C2, S1};
bv_dec_align({bv_decimal, C1, S1}, {bv_decimal, C2, S2}) when S1 > S2 ->
    {C1, C2 * bv_pow(10, S1 - S2), S1};
bv_dec_align({bv_decimal, C1, S1}, {bv_decimal, C2, S2}) ->
    {C1 * bv_pow(10, S2 - S1), C2, S2}.

bv_dec_add(A, B) ->
    {C1, C2, S} = bv_dec_align(bv_dec_ensure(A), bv_dec_ensure(B)),
    {bv_decimal, C1 + C2, S}.
bv_dec_sub(A, B) ->
    {C1, C2, S} = bv_dec_align(bv_dec_ensure(A), bv_dec_ensure(B)),
    {bv_decimal, C1 - C2, S}.
bv_dec_mul(A0, B0) ->
    {bv_decimal, C1, S1} = bv_dec_ensure(A0),
    {bv_decimal, C2, S2} = bv_dec_ensure(B0),
    {bv_decimal, C1 * C2, S1 + S2}.
bv_dec_rem(A, B) ->
    {C1, C2, S} = bv_dec_align(bv_dec_ensure(A), bv_dec_ensure(B)),
    {bv_decimal, C1 - (C1 div C2) * C2, S}.

bv_dec_div_exact(A0, B0) ->
    {bv_decimal, Num, NS} = bv_dec_ensure(A0),
    {bv_decimal, Den, DS} = bv_dec_ensure(B0),
    case Den of
        0 -> error(decimal_division_by_zero);
        _ -> ok
    end,
    case Num of
        0 -> {bv_decimal, 0, 0};
        _ ->
            AbsNum = abs(Num), AbsDen = abs(Den),
            G = bv_gcd(AbsNum, AbsDen),
            ReducedDen = AbsDen div G,
            %% Check termination: reduced denominator must have only factors 2 and 5
            D1 = bv_remove_factor(ReducedDen, 2),
            D2 = bv_remove_factor(D1, 5),
            case D2 of
                1 ->
                    Sign = case (Num < 0) xor (Den < 0) of true -> -1; false -> 1 end,
                    bv_dec_long_div(AbsNum, AbsDen, NS, DS, Sign);
                _ -> error(non_terminating_decimal_division)
            end
    end.

bv_dec_long_div(Num, Den, NS, DS, Sign) ->
    {RC, Extra} = bv_dec_extend(Num, Den, 0),
    RS0 = NS + Extra - DS,
    {RC2, RS2} = if RS0 < 0 -> {RC * bv_pow(10, -RS0), 0}; true -> {RC, RS0} end,
    {RC3, RS3} = bv_dec_strip_zeros(RC2, RS2),
    {bv_decimal, Sign * RC3, RS3}.

bv_dec_extend(Num, Den, Extra) ->
    case Num rem Den of
        0 -> {Num div Den, Extra};
        _ -> bv_dec_extend(Num * 10, Den, Extra + 1)
    end.

bv_dec_strip_zeros(C, 0) -> {C, 0};
bv_dec_strip_zeros(C, S) when C rem 10 =:= 0 -> bv_dec_strip_zeros(C div 10, S - 1);
bv_dec_strip_zeros(C, S) -> {C, S}.

bv_gcd(A, 0) -> A;
bv_gcd(A, B) -> bv_gcd(B, A rem B).

bv_remove_factor(N, _) when N =:= 1 -> 1;
bv_remove_factor(N, F) ->
    case N rem F of
        0 -> bv_remove_factor(N div F, F);
        _ -> N
    end.

bv_dec_pow(_, 0) -> {bv_decimal, 1, 0};
bv_dec_pow(A, Exp) when Exp > 0 ->
    bv_dec_pow_pos(bv_dec_ensure(A), Exp);
bv_dec_pow(A, Exp) when Exp < 0 ->
    Base = bv_dec_pow_pos(bv_dec_ensure(A), -Exp),
    bv_dec_div_exact({bv_decimal, 1, 0}, Base).

bv_dec_pow_pos(Base, 1) -> Base;
bv_dec_pow_pos(Base, Exp) ->
    R = bv_dec_pow_pos(Base, Exp - 1),
    bv_dec_mul(R, Base).

bv_dec_cmp(A, B) ->
    {C1, C2, _} = bv_dec_align(bv_dec_ensure(A), bv_dec_ensure(B)),
    if C1 < C2 -> -1; C1 > C2 -> 1; true -> 0 end.

bv_dec_ensure({bv_decimal, C, S}) -> {bv_decimal, C, S};
bv_dec_ensure(V) when is_integer(V) -> {bv_decimal, V, 0};
bv_dec_ensure(V) when is_float(V) -> bv_dec_from_number(V).

bv_dec_op(A, '+', B) -> bv_dec_add(A, B);
bv_dec_op(A, '-', B) -> bv_dec_sub(A, B);
bv_dec_op(A, '*', B) -> bv_dec_mul(A, B);
bv_dec_op(A, '/', B) -> bv_dec_div_exact(A, B);
bv_dec_op(A, '%', B) -> bv_dec_rem(A, B);
bv_dec_op(A, '**', B) -> bv_dec_pow(A, B);
bv_dec_op(A, '===', B) -> bv_dec_cmp(A, B) =:= 0;
bv_dec_op(A, '!==', B) -> bv_dec_cmp(A, B) =/= 0;
bv_dec_op(A, '>', B) -> bv_dec_cmp(A, B) > 0;
bv_dec_op(A, '<', B) -> bv_dec_cmp(A, B) < 0;
bv_dec_op(A, '>=', B) -> bv_dec_cmp(A, B) >= 0;
bv_dec_op(A, '<=', B) -> bv_dec_cmp(A, B) =< 0.

%% ── Stringification for interpolated strings ("...#{v}...") ────────────────
%% Integer → decimal digits; Decimal → decimal with preserved scale;
%% Float → mantissa (required decimal point, shortest round-trippable, no
%% truncation) + "e" + signed exponent; Boolean → "true"/"false"; Text → self.
bv_str(V) when is_binary(V) -> V;
bv_str(true) -> <<"true">>;
bv_str(false) -> <<"false">>;
bv_str(V) when is_integer(V) -> integer_to_binary(V);
bv_str({bv_decimal, C, S}) -> bv_str_decimal(C, S);
bv_str(V) when is_float(V) -> bv_str_float(V);
bv_str(null) -> <<>>;
bv_str(V) -> list_to_binary(io_lib:format("~p", [V])).

bv_str_decimal(C, 0) -> integer_to_binary(C);
bv_str_decimal(C, S) when C < 0 ->
    Abs = bv_str_decimal_pos(-C, S),
    <<"-", Abs/binary>>;
bv_str_decimal(C, S) -> bv_str_decimal_pos(C, S).

bv_str_decimal_pos(Abs, S) ->
    AbsS = integer_to_binary(Abs),
    Len = byte_size(AbsS),
    if
        S >= Len ->
            Pad = binary:copy(<<"0">>, S - Len),
            <<"0.", Pad/binary, AbsS/binary>>;
        true ->
            Split = Len - S,
            <<IntPart:Split/binary, FracPart/binary>> = AbsS,
            <<IntPart/binary, ".", FracPart/binary>>
    end.

%% A Float on the wire, in its most compact readable form: its Text's digits, no \`.0\` and no \`+\`
%% (\`4e0\`, \`1.5e0\`, \`1e-10\`).
bv_wire_float(F) -> binary:replace(binary:replace(bv_str_float(F), <<".0e">>, <<"e">>), <<"e+">>, <<"e">>).
bv_str_float(V) when V =:= 0.0 -> <<"0.0e+0">>;
bv_str_float(V) ->
    %% Use shortest round-trippable representation (OTP 25+) then normalise
    %% into mantissa + 'e' + signed-exponent form. The 'short' option may
    %% return either "D.DDDD" or "D.DDDDeNN" depending on magnitude; the
    %% code below handles both by re-deriving the exponent from the
    %% decimal point position.
    Raw = float_to_binary(V, [short]),
    bv_format_float(Raw).

bv_format_float(Raw) ->
    {Sign, Rest1} = case Raw of
        <<"-", R/binary>> -> {<<"-">>, R};
        _ -> {<<"">>, Raw}
    end,
    {M0, E0} = case binary:split(Rest1, <<"e">>) of
        [M] -> {M, 0};
        [M, E] -> {M, binary_to_integer(E)}
    end,
    {IntPart, FracPart} = case binary:split(M0, <<".">>) of
        [I] -> {I, <<"">>};
        [I, F] -> {I, F}
    end,
    AllDigits = <<IntPart/binary, FracPart/binary>>,
    IntLen = byte_size(IntPart),
    case bv_find_first_nonzero(AllDigits, 0) of
        -1 -> <<Sign/binary, "0.0e+0">>;
        NonZero ->
            NewExp = E0 + (IntLen - 1) - NonZero,
            DigitsFromStart = binary:part(AllDigits, NonZero, byte_size(AllDigits) - NonZero),
            Trimmed = bv_trim_right_zero(DigitsFromStart),
            <<FirstDigit:1/binary, RestDigits/binary>> = Trimmed,
            Mantissa = case RestDigits of
                <<>> -> <<FirstDigit/binary, ".0">>;
                _ -> <<FirstDigit/binary, ".", RestDigits/binary>>
            end,
            ExpSign = if NewExp < 0 -> <<"-">>; true -> <<"+">> end,
            ExpAbs = abs(NewExp),
            ExpBin = integer_to_binary(ExpAbs),
            <<Sign/binary, Mantissa/binary, "e", ExpSign/binary, ExpBin/binary>>
    end.

bv_find_first_nonzero(B, I) when I >= byte_size(B) -> -1;
bv_find_first_nonzero(B, I) ->
    case binary:at(B, I) of
        $0 -> bv_find_first_nonzero(B, I + 1);
        _ -> I
    end.

bv_trim_right_zero(<<>>) -> <<>>;
bv_trim_right_zero(B) ->
    L = byte_size(B),
    case binary:at(B, L - 1) of
        $0 -> bv_trim_right_zero(binary:part(B, 0, L - 1));
        _ -> B
    end.

%% ── JSON codec (subset) ─────────────────────────────────────────────────────
-define(IS_WS(C), (C =:= $\\s orelse C =:= $\\t orelse C =:= $\\n orelse C =:= $\\r)).

json_decode(Bin) ->
    {Val, _} = json_parse_value(skip_ws(Bin)),
    Val.

skip_ws(<<C, Rest/binary>>) when ?IS_WS(C) -> skip_ws(Rest);
skip_ws(Bin) -> Bin.

json_parse_value(<<"null", R/binary>>) -> {null, R};
json_parse_value(<<"true", R/binary>>) -> {true, R};
json_parse_value(<<"false", R/binary>>) -> {false, R};
json_parse_value(<<$", _/binary>> = B) -> json_parse_string(B);
json_parse_value(<<$[, R/binary>>) -> json_parse_array(skip_ws(R), []);
json_parse_value(<<\${, R/binary>>) -> json_parse_object(skip_ws(R), #{});
json_parse_value(Bin) -> json_parse_number(Bin).

json_parse_string(<<$", Rest/binary>>) -> json_parse_string_body(Rest, []).
json_parse_string_body(<<$", Rest/binary>>, Acc) -> {iolist_to_binary(lists:reverse(Acc)), Rest};
json_parse_string_body(<<$\\\\, $", Rest/binary>>, Acc) -> json_parse_string_body(Rest, [$"|Acc]);
json_parse_string_body(<<$\\\\, $\\\\, Rest/binary>>, Acc) -> json_parse_string_body(Rest, [$\\\\|Acc]);
json_parse_string_body(<<$\\\\, $/, Rest/binary>>, Acc) -> json_parse_string_body(Rest, [$/|Acc]);
json_parse_string_body(<<$\\\\, $n, Rest/binary>>, Acc) -> json_parse_string_body(Rest, [$\\n|Acc]);
json_parse_string_body(<<$\\\\, $t, Rest/binary>>, Acc) -> json_parse_string_body(Rest, [$\\t|Acc]);
json_parse_string_body(<<$\\\\, $r, Rest/binary>>, Acc) -> json_parse_string_body(Rest, [$\\r|Acc]);
json_parse_string_body(<<$\\\\, $b, Rest/binary>>, Acc) -> json_parse_string_body(Rest, [$\\b|Acc]);
json_parse_string_body(<<$\\\\, $f, Rest/binary>>, Acc) -> json_parse_string_body(Rest, [$\\f|Acc]);
json_parse_string_body(<<$\\\\, $u, A, B, C, D, Rest/binary>>, Acc) ->
    Cp = list_to_integer([A,B,C,D], 16),
    json_parse_string_body(Rest, [<<Cp/utf8>>|Acc]);
json_parse_string_body(<<C, Rest/binary>>, Acc) -> json_parse_string_body(Rest, [C|Acc]).

%% A number's lexeme is its kind (notes/wire-untagged-scalars-2026-12-09.md): with no fraction
%% or exponent an Integer, with a fraction a Decimal, with an exponent a Float.
json_parse_number(Bin) -> json_parse_number(Bin, [], integer).
json_parse_number(<<$-, R/binary>>, Acc, K) -> json_parse_number(R, [$-|Acc], K);
json_parse_number(<<$., R/binary>>, Acc, integer) -> json_parse_number(R, [$.|Acc], decimal);
json_parse_number(<<$e, R/binary>>, Acc, _) -> json_parse_number(R, [$e|Acc], float);
json_parse_number(<<$E, R/binary>>, Acc, _) -> json_parse_number(R, [$E|Acc], float);
json_parse_number(<<$+, R/binary>>, Acc, K) -> json_parse_number(R, [$+|Acc], K);
json_parse_number(<<C, R/binary>>, Acc, K) when C >= $0, C =< $9 -> json_parse_number(R, [C|Acc], K);
json_parse_number(Rest, Acc, integer) -> {list_to_integer(lists:reverse(Acc)), Rest};
json_parse_number(Rest, Acc, decimal) ->
    {Int, [$. | Frac]} = lists:splitwith(fun(C) -> C =/= $. end, lists:reverse(Acc)),
    %% Its trailing zeros dropped, as a literal's are.
    Kept = lists:reverse(lists:dropwhile(fun(C) -> C =:= $0 end, lists:reverse(Frac))),
    {{bv_decimal, list_to_integer(Int ++ Kept), length(Kept)}, Rest};
json_parse_number(Rest, Acc, float) ->
    S = lists:reverse(Acc),
    %% Erlang list_to_float requires a decimal point; JSON may omit it (e.g. "1e10")
    S2 = case {lists:member($., S), lists:member($e, S) orelse lists:member($E, S)} of
        {false, true} ->
            %% Insert ".0" before the 'e'/'E'
            {Pre, [ExpChar|Post]} = lists:splitwith(fun(C) -> C =/= $e andalso C =/= $E end, S),
            Pre ++ [$., $0, ExpChar | Post];
        _ -> S
    end,
    {list_to_float(S2), Rest}.

json_parse_array(<<$], R/binary>>, Acc) -> {lists:reverse(Acc), R};
json_parse_array(Bin, Acc) ->
    {Val, R1} = json_parse_value(skip_ws(Bin)),
    R2 = skip_ws(R1),
    case R2 of
        <<$,, R3/binary>> -> json_parse_array(skip_ws(R3), [Val|Acc]);
        <<$], R3/binary>> -> {lists:reverse([Val|Acc]), R3}
    end.

json_parse_object(<<$}, R/binary>>, Acc) -> {Acc, R};
json_parse_object(Bin, Acc) ->
    {Key, R1} = json_parse_string(skip_ws(Bin)),
    <<$:, R2/binary>> = skip_ws(R1),
    {Val, R3} = json_parse_value(skip_ws(R2)),
    R4 = skip_ws(R3),
    case R4 of
        <<$,, R5/binary>> -> json_parse_object(skip_ws(R5), Acc#{Key => Val});
        <<$}, R5/binary>> -> {Acc#{Key => Val}, R5}
    end.

%% ── JSON encoder ────────────────────────────────────────────────────────────
%% A tuple of one positional value and no named part is that value in a reply, and one of named
%% values only their map, everywhere this program holds one
%% (notes/wire-one-slot-inside-2026-12-10.md, notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md).
%% An op's arg tuple is always a list, so each op element's JSON type says what it is: a name,
%% args, a subop. A ty reduces [T] to T at every level, an op's included: a one-value arg tuple's
%% tag is that value's alone. A message goes on the wire as it is held.
%% A value's own tag, never a tuple's: a type, or a % form. A plain list of tags is a tuple's,
%% a map a named part's.
bv_lone_tag_(T) when is_binary(T) -> true;
bv_lone_tag_([<<"%", _/binary>> | _]) -> true;
bv_lone_tag_(_) -> false.
%% A one-slot tuple: a list of one positional value and no named part. A typed value is a value.
bv_one_slot_([V]) -> not is_map(V) orelse is_map_key(<<"__type">>, V);
bv_one_slot_(_) -> false.
%% A reply's one value in brackets: a list of one positional value whose tag isn't a value's own.
bv_bracketed_one_([V], T) when not is_map(V) -> not bv_lone_tag_(T);
bv_bracketed_one_(_, _) -> false.
%% Whether a message as it came off the wire is malformed: an op's args not a list, or an empty
%% one (a call of none is its name); an op's tags in brackets, or a reply's; a reply that
%% collapses, in brackets; a Blob that isn't base64.
bv_bad_wire_(M) when is_map(M) ->
    Ty_ = maps:get(<<"ty">>, M, undefined),
    BadOp_ = case maps:get(<<"op">>, M, null) of
        Op_ when is_list(Op_), length(Op_) > 1 ->
            (length(Op_) > 2 andalso Ty_ =/= undefined andalso not is_list(Ty_))
                orelse bv_bad_args_(lists:droplast(Op_), bv_op_tys_(Op_, Ty_));
        _ -> false
    end,
    BadRe_ = case maps:find(<<"re">>, M) of
        {ok, Re_} -> (is_list(Ty_) andalso length(Ty_) =:= 1) orelse bv_bracketed_one_(Re_, Ty_);
        error -> false
    end,
    BadOp_ orelse BadRe_ orelse bv_bad_blob_(M);
bv_bad_wire_(_) -> false.
%% An op's arg tuples, each with its entry of the op's tags.
bv_bad_args_([], _) -> false;
bv_bad_args_([A | As], Tys) when is_list(A), A =/= [] ->
    {T_, Rest_} = case Tys of [T0_ | R0_] -> {T0_, R0_}; _ -> {undefined, Tys} end,
    bv_bad_arg_ty_(A, T_) orelse bv_bad_args_(As, Rest_);
bv_bad_args_(_, _) -> true.
%% Whether an arg tuple's tags are malformed for it: a one-value tuple's in brackets, or a list
%% of another length than its values.
bv_bad_arg_ty_(_, undefined) -> false;
bv_bad_arg_ty_([_], T) -> is_list(T) andalso not bv_lone_tag_(T);
bv_bad_arg_ty_(A, T) -> not is_list(T) orelse bv_lone_tag_(T) orelse length(T) =/= length(A).
%% Whether a message taken in (bv_mark_bad_) was found malformed; a test's too.
bv_bad_tuple_(M) when is_map(M) ->
    maps:get(bv_bad_, M, false) =:= true
        orelse case maps:get(<<"test">>, M, null) of T0_ when is_map(T0_) -> bv_bad_tuple_(T0_); _ -> false end;
bv_bad_tuple_(_) -> false.
%% The tags of an op's arg tuples, one entry per tuple: its ty reduced, so one tuple's (a
%% single-step op's) is its entry alone.
bv_op_tys_(_, undefined) -> undefined;
bv_op_tys_(_, null) -> null;
bv_op_tys_(Op, Ty) when is_list(Op), length(Op) =:= 2 -> [Ty];
bv_op_tys_(_, Ty) -> Ty.
%% An arg tuple's tags, one per value, from its entry of the op's ty: a one-value tuple's is that
%% value's tag alone.
bv_arg_tags_(_, T) when T =:= null; T =:= undefined -> T;
bv_arg_tags_([_], T) -> [T];
bv_arg_tags_(_, T) -> T.
%% Tags, one per value, as a ty holds them: one value's alone.
bv_reduce_ty_([T]) -> T;
bv_reduce_ty_(Ts) -> Ts.

%% A List's tag: [%t, List, T], T its elements' tags by position, a tuple: one element's tag
%% alone, none for an empty List (notes/wire-one-slot-inside-2026-12-10.md). A List's type, as
%% the compiler writes a declared one, is [%t, List, [El]]: each element is an El.
bv_is_list_tag_([<<"%t">>, <<"List">>]) -> true;
bv_is_list_tag_([<<"%t">>, <<"List">>, _]) -> true;
bv_is_list_tag_(_) -> false.
%% A List type's element type; undefined for a List's tag.
bv_list_el_([<<"%t">>, <<"List">>, [El]]) -> case bv_lone_tag_([El]) of true -> undefined; false -> El end;
bv_list_el_(_) -> undefined.
%% The tags of a List's N elements, by its tag or its type.
bv_list_tags_(Tag, N) ->
    case bv_list_el_(Tag) of
        undefined ->
            case Tag of
                [_, _, T] -> case is_list(T) andalso not bv_lone_tag_(T) of true -> T; false -> [T] end;
                _ -> []
            end;
        El -> lists:duplicate(N, El)
    end.
%% A List's tag from its elements' tags.
bv_list_tag_([]) -> [<<"%t">>, <<"List">>];
bv_list_tag_([T]) -> [<<"%t">>, <<"List">>, T];
bv_list_tag_(Ts) -> [<<"%t">>, <<"List">>, Ts].
%% A Map's tag (notes/map-and-collection-literals-2026-12-26.md): [%t, Map, E], E its entries'
%% tags, a [KT, VT] pair each, in its entries' order; none for an empty Map. A Map of one entry is
%% that entry, [K, V], its tag the entry's alone, as a List of one is its element. A Map's type,
%% as the compiler writes a declared one, is the same form, [%t, Map, [K, V]]: each entry a (K, V).
bv_is_map_tag_([<<"%t">>, <<"Map">> | _]) -> true;
bv_is_map_tag_(_) -> false.
%% Whether a Map's tag is one entry's, or its type: its key's tag a name or a tagged form.
bv_map_one_([_, _, [K, _]]) -> bv_lone_tag_(K);
bv_map_one_(_) -> false.
%% A Map's [K, V] pairs in its wire form, by its tag: one entry alone (a key is never a list), or
%% its pairs; undefined for a value of no Map's form.
bv_map_pairs_(T, [K, _] = P) when not is_list(K) -> case bv_map_one_(T) of true -> [P]; false -> undefined end;
bv_map_pairs_(_, Ps) when is_list(Ps) ->
    case lists:all(fun([_, _]) -> true; (_) -> false end, Ps) of true -> Ps; false -> undefined end;
bv_map_pairs_(_, _) -> undefined.
%% The tags of a Map's N entries, a [KT, VT] pair each, by its tag or its type.
bv_map_tags_([_, _], _) -> [];
bv_map_tags_([_, _, P] = T, N) -> case bv_map_one_(T) of true -> lists:duplicate(N, P); false -> P end.
%% A Map's tag from its entries' tags: one entry's alone.
bv_map_tag_([]) -> [<<"%t">>, <<"Map">>];
bv_map_tag_([T]) -> [<<"%t">>, <<"Map">>, T];
bv_map_tag_(Ts) -> [<<"%t">>, <<"Map">>, Ts].
%% A value and its tag as a message holds them, from the value as the program holds it and its
%% slot's type: a List's tag its elements' tags by position, and a List of one that element, its
%% tag saying it's a List; a tuple's values and a named part's each so. A value in a message's
%% form already (a List not matching its tag's count) is as it is.
%% A Tuple held packed of one positional value and no named part is that value, its shape's one
%% tag its tag.
bv_msg_tagged_({[X], []}, T) ->
    bv_msg_tagged_(X, case T of [T1] when not is_map(T1) -> case bv_lone_tag_(T) of true -> T; false -> T1 end; _ -> T end);
%% A Map's entries, each key and value tagged by its own; one entry is its pair alone.
bv_msg_tagged_(V, [<<"%t">>, <<"Map">> | _] = T) ->
    case bv_map_pairs_(T, bv_out_(V)) of
        undefined -> {V, T};
        Ps_ ->
            Tags_ = bv_map_tags_(T, length(Ps_)),
            case length(Tags_) =:= length(Ps_) of
                false -> {V, T};
                true ->
                    Out_ = lists:zipwith(fun([K_, X_], [KT_, XT_]) ->
                        {KV_, KT1_} = bv_msg_tagged_(K_, KT_), {XV_, XT1_} = bv_msg_tagged_(X_, XT_),
                        {[KV_, XV_], [KT1_, XT1_]} end, Ps_, Tags_),
                    {case Out_ of [{P_, _}] -> P_; _ -> [P_ || {P_, _} <- Out_] end, bv_map_tag_([PT_ || {_, PT_} <- Out_])}
            end
    end;
bv_msg_tagged_(V, T) ->
    case bv_is_list_tag_(T) of
        true when is_list(V) ->
            Tags_ = bv_list_tags_(T, length(V)),
            case length(Tags_) =/= length(V) of
                true -> {V, T};
                false ->
                    Out_ = lists:zipwith(fun bv_msg_tagged_/2, V, Tags_),
                    Tag_ = bv_list_tag_([OT_ || {_, OT_} <- Out_]),
                    {case Out_ of [{X_, _}] -> X_; _ -> [X_ || {X_, _} <- Out_] end, Tag_}
            end;
        true -> {V, T};
        %% A value in a union slot is tagged with its own type (notes/wire-list-tags-2026-12-10.md).
        false when is_list(T), T =/= [], hd(T) =:= <<"%or">> ->
            K_ = bv_as_kind(V),
            %% A function's address (#<:~f>), where Text isn't a member, is the union's one function.
            Fns_ = [M_ || [<<"%f">> | _] = M_ <- tl(T)],
            case {lists:member(K_, tl(T)), V, Fns_, lists:member(<<"Text">>, tl(T))} of
                {true, _, _, _} -> {V, K_};
                {false, <<"#<", _/binary>>, [Fn_], false} -> {V, Fn_};
                _ -> {V, T}
            end;
        false when is_list(T), is_list(V), length(V) =:= length(T) ->
            case bv_lone_tag_(T) of
                true -> {V, T};
                false ->
                    Out_ = lists:zipwith(fun bv_msg_tagged_/2, V, T),
                    {[X_ || {X_, _} <- Out_], [OT_ || {_, OT_} <- Out_]}
            end;
        false when is_map(T), is_map(V), not is_map_key(<<"__type">>, V) ->
            maps:fold(fun(K_, KT_, {VA_, TA_}) ->
                case maps:find(K_, V) of
                    {ok, KV_} -> {KV2_, KT2_} = bv_msg_tagged_(KV_, KT_), {VA_#{K_ => KV2_}, TA_#{K_ => KT2_}};
                    error -> {VA_, TA_}
                end
            end, {V, T}, T);
        _ -> {V, T}
    end.
%% A value as the program holds it, from it as a message holds it, by its tag: a List of one
%% (its tag says one element) is a list of that element.
bv_msg_untag_(V, T) ->
    case bv_is_list_tag_(T) of
        true ->
            case bv_list_el_(T) of
                undefined ->
                    case {T, bv_list_tags_(T, 0)} of
                        {[_, _], _} -> V;
                        {_, [One_]} -> [bv_msg_untag_(V, One_)];
                        {_, Tags_} when is_list(V), length(V) =:= length(Tags_) -> lists:zipwith(fun bv_msg_untag_/2, V, Tags_);
                        _ -> V
                    end;
                El_ when is_list(V) -> [bv_msg_untag_(X_, El_) || X_ <- V];
                _ -> V
            end;
        false when is_list(T), is_list(V), length(V) =:= length(T) ->
            case bv_lone_tag_(T) of
                true -> V;
                false -> lists:zipwith(fun bv_msg_untag_/2, V, T)
            end;
        false when is_map(T), is_map(V), not is_map_key(<<"__type">>, V) ->
            maps:map(fun(K_, X_) -> case maps:find(K_, T) of {ok, KT_} -> bv_msg_untag_(X_, KT_); error -> X_ end end, V);
        _ -> V
    end.
%% A message off the wire that is malformed is marked so (bv_bad_), a test's too; a reply's re
%% is then bv_malformed. Its values stay in their message form, read by their tags where they
%% are read (bv_read_arg_, bv_read_re_).
bv_mark_bad_(M) when is_map(M) ->
    M1 = case maps:find(<<"test">>, M) of {ok, T0_} when is_map(T0_) -> M#{<<"test">> => bv_mark_bad_(T0_)}; _ -> M end,
    case bv_bad_wire_(M1) of
        true when is_map_key(<<"op">>, M1) -> M1#{bv_bad_ => true};
        true -> M1#{<<"re">> => bv_malformed};
        false -> M1
    end;
bv_mark_bad_(M) -> M.
%% An op's message as it is built, from its arg tuple as the program holds it (a list) and its
%% ty entry (bv_call_tagged_).
%% A request as it leaves: its args as the wire takes them, by what they are (bv_out_), made here,
%% not where they're written; then in their message form by their tags.
bv_op_msg_(#{<<"op">> := [Arg_, Name_], <<"ty">> := Ty_} = M) when Ty_ =/= null, is_list(Arg_) ->
    {Arg2_, Ty2_} = bv_call_tagged_(bv_out_(Arg_), Ty_),
    M#{<<"op">> => [Arg2_, Name_], <<"ty">> => Ty2_};
bv_op_msg_(#{<<"op">> := [Arg_, Name_]} = M) when is_list(Arg_) -> M#{<<"op">> => [bv_out_(Arg_), Name_]};
bv_op_msg_(M) -> M.
%% An arg tuple and its ty entry in their message form: each value so (bv_msg_tagged_), the tags
%% reduced, a one-value tuple's that value's alone.
bv_call_tagged_([V], T) -> {V2_, T2_} = bv_msg_tagged_(V, T), {[V2_], T2_};
bv_call_tagged_(A, T) when is_list(T), length(A) =:= length(T) ->
    Out_ = lists:zipwith(fun bv_msg_tagged_/2, A, T),
    {[X_ || {X_, _} <- Out_], [OT_ || {_, OT_} <- Out_]};
bv_call_tagged_(A, T) -> {A, T}.
%% A reply's message as it is built, from its values as the program holds them and their tags.
bv_re_msg_(#{<<"re">> := Re_, <<"ty">> := Ty_} = M) when Ty_ =/= null ->
    {Re2_, Ty2_} = bv_msg_tagged_(Re_, Ty_),
    M#{<<"re">> => Re2_, <<"ty">> => Ty2_};
bv_re_msg_(M) -> M.
%% An op's arg tuple, as a message holds it, read by its tags (ty) as the program holds it: each
%% value by its own tag.
bv_read_arg_(Payload, Ty) when Ty =:= null; Ty =:= undefined -> Payload;
bv_read_arg_(Payload, Ty) when is_list(Payload) ->
    case bv_arg_tags_(Payload, Ty) of
        Tags_ when is_list(Tags_), length(Tags_) =:= length(Payload) -> lists:zipwith(fun bv_msg_untag_/2, Payload, Tags_);
        _ -> Payload
    end;
bv_read_arg_(Payload, _) -> Payload.
%% A reply's values, as a message holds them, read by their tags as the program holds them.
bv_read_re_(Re, Ty) when Ty =:= null; Ty =:= undefined -> (bv_mod_()):bv_unwire_reply(Re, Ty);
bv_read_re_(Re, Ty) -> (bv_mod_()):bv_unwire_reply(bv_msg_untag_(Re, Ty), Ty).

json_encode(null) -> <<"null">>;
json_encode(true) -> <<"true">>;
json_encode(false) -> <<"false">>;
%% A number by its lexeme (json_parse_number): a Decimal with its fraction, a whole one's '.0',
%% and a Float as Brevity writes one, with its exponent.
json_encode({bv_decimal, C, 0}) -> <<(integer_to_binary(C))/binary, ".0">>;
json_encode({bv_decimal, C, S}) -> bv_dec_to_iodata(C, S);
%% A hole of live text's parts (notes/live-text-holes-2026-12-05.md): its address under us.
json_encode({bv_hole, N, _}) -> json_encode_string(<<"#<:", N/binary, ">">>);
%% A value held with what it is (bv_dyn_): the value.
json_encode({bv_dyn, V, _}) -> json_encode(V);
json_encode(I) when is_integer(I) -> integer_to_binary(I);
json_encode(F) when is_float(F) -> bv_wire_float(F);
json_encode(B) when is_binary(B) -> json_encode_string(B);
json_encode({bv_map, _} = Map) -> json_encode(bv_out_(Map));
json_encode(L) when is_list(L) ->
    Inner = lists:join($,, [json_encode(E) || E <- L]),
    iolist_to_binary([$[, Inner, $]]);
json_encode(M) when is_map(M) ->
    Pairs = maps:fold(fun(K, V, Acc) ->
        KB = if is_binary(K) -> K; is_atom(K) -> atom_to_binary(K); true -> K end,
        [[json_encode_string(KB), $:, json_encode(V)] | Acc]
    end, [], M),
    %% Sort for deterministic output
    Sorted = lists:sort(Pairs),
    iolist_to_binary([\${, lists:join($,, Sorted), $}]);
json_encode(_) -> <<"null">>.

json_encode_string(Bin) ->
    Escaped = json_escape(Bin, []),
    iolist_to_binary([$", Escaped, $"]).

json_escape(<<>>, Acc) -> lists:reverse(Acc);
json_escape(<<$", R/binary>>, Acc) -> json_escape(R, [$", $\\\\|Acc]);
json_escape(<<$\\\\, R/binary>>, Acc) -> json_escape(R, [$\\\\, $\\\\|Acc]);
json_escape(<<$\\n, R/binary>>, Acc) -> json_escape(R, [$n, $\\\\|Acc]);
json_escape(<<$\\r, R/binary>>, Acc) -> json_escape(R, [$r, $\\\\|Acc]);
json_escape(<<$\\t, R/binary>>, Acc) -> json_escape(R, [$t, $\\\\|Acc]);
json_escape(<<C, R/binary>>, Acc) when C < 32 -> json_escape(R, [io_lib:format("\\\\u~4.16.0b", [C])|Acc]);
json_escape(<<C/utf8, R/binary>>, Acc) when C > 127 ->
    json_escape(R, [unicode:characters_to_binary([C])|Acc]);
json_escape(<<C, R/binary>>, Acc) -> json_escape(R, [C|Acc]).

%% ── Tuple helpers ───────────────────────────────────────────────────────
%% A tuple's named part as held: its names and values, a keyword list sorted by name
%% (notes/typed-tree-values-held-2026-12-15.md), not a map: a map is a term's fields, or the
%% named part of a message as it came (a JSON object). From such a map, or as it is.
bv_kw_(M) when is_map(M) -> lists:keysort(1, maps:to_list(M));
bv_kw_(L) when is_list(L) -> L.
bv_kw_get_(K, KW, D) -> case lists:keyfind(K, 1, KW) of {_, V} -> V; false -> D end.
bv_kw_find_(K, KW) -> case lists:keyfind(K, 1, KW) of {_, V} -> {ok, V}; false -> error end.
%% Two sorted named parts as one; a name in both, B's.
bv_kw_merge_(A, B) -> lists:ukeymerge(1, B, A).
bv_kw_without_(Ks, KW) -> [E || {K, _} = E <- KW, not lists:member(K, Ks)].
%% Each value's tag, the tags' map, as a ty holds them.
bv_kw_tys_(KW) -> maps:from_list([{K, bv_ty_of(V, [])} || {K, V} <- KW]).
%% A tuple held whole that is a reply of null: null alone.
bv_is_null_(null) -> true;
bv_is_null_({[null], []}) -> true;
bv_is_null_(_) -> false.
bv_object_pack({Pos_, Named_}) when is_list(Pos_), is_list(Named_) -> {Pos_, Named_};
%% A reply or an arg as a message holds it, with its tag (bv_re_, bv_arg_).
bv_object_pack({bv_re, Re_, Ty_}) -> bv_tuple_vals_(Re_, Ty_);
bv_object_pack({bv_arg, P_, T_}) -> bv_arg_vals_(P_, T_);
bv_object_pack({bv_varg, P_, T_}) -> bv_arg_vals_(P_, T_);
%% Untagged by design: nothing (null, a void reply, no args), and a self-return.
bv_object_pack(null) -> {[], []};
bv_object_pack(<<"#<:>">> = V) -> {[V], []};
%% An instance replying itself (an \`as\` of its own class): its process, as a self-return is.
bv_object_pack(P_) when is_pid(P_) -> {[P_], []};
bv_object_pack(V) when V =:= []; V =:= #{} -> {[], []};
bv_object_pack(V) -> erlang:error({bv_untyped_pack, V}).
%% A reply read where its type is known: as it came when it carries its tags (a pair, bv_re_),
%% else by the tag of that type, never by its shape.
bv_object_typed_({Pos_, Named_} = V, _) when is_list(Pos_), is_list(Named_) -> V;
%% A reply tagged with a type this program doesn't know (a dependency's tag spelled with its local
%% name, an unknown authority) comes in as the type the caller expects: its value, held with the
%% tag it came with, read as that type.
bv_object_typed_({bv_re, Re, Ty} = V, Want) when is_binary(Ty), is_binary(Want) ->
    case binary:match(Ty, <<":">>) =/= nomatch andalso (bv_mod_()):bv_type_name(Ty) =:= undefined
            andalso (bv_mod_()):bv_type_name(Want) =/= undefined of
        true -> bv_object_pack({bv_re, (bv_mod_()):bv_unwire_reply(bv_undyn_(Re), Want), Want});
        false -> bv_object_pack(V)
    end;
bv_object_typed_({bv_re, _, _} = V, _) -> bv_object_pack(V);
bv_object_typed_(V, Ty) when Ty =/= null, Ty =/= undefined -> bv_tuple_vals_(V, Ty);
bv_object_typed_(V, _) -> bv_object_pack(V).

%% ── Calls in a program ──────────────────────────────────────────────────
%% A call's arg tuple as a message holds it (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md):
%% always a list, its values then any named ones in a map at its end, and its ty entry, reduced:
%% one value's tag alone. No args is #{}.
%% {bv_arg, Arg, Tag} carries the tags it was given; {bv_varg, Arg, Tag} a call's in this program,
%% tagged by its values as they are, which picks an overload by its values (bv_tagged_).
bv_arg_(V) -> {bv_varg, [V], bv_ty_of(V, [])}.
%% Named, the call's named args: a map as codegen writes them, or a pair's named part as held.
bv_args_(Pos, Named) when Named =:= #{}; Named =:= [] -> {bv_varg, Pos, bv_reduce_ty_([bv_ty_of(X_, []) || X_ <- Pos])};
bv_args_(Pos, Named0) -> Named = maps:from_list(bv_kw_(Named0)), {bv_varg, Pos ++ [Named], bv_reduce_ty_([bv_ty_of(X_, []) || X_ <- Pos] ++ [bv_named_ty_(Named)])}.
bv_named_arg_(Named) -> {bv_varg, [Named], bv_named_ty_(Named)}.
bv_named_ty_(Named) -> maps:map(fun(_, X_) -> bv_ty_of(X_, []) end, Named).
%% The message a handler runs with for a call's arg, its tag in ty, and the arg.
bv_arg_in_({bv_arg, P, T}, Msg) -> {Msg#{<<"ty">> => T}, P};
bv_arg_in_({bv_varg, P, T}, Msg) -> {Msg#{<<"ty">> => T, bv_by_value_ => true}, P};
bv_arg_in_(P, Msg) -> {Msg, P}.
%% A test's write's value, the arg tuple as a reply holds one: read by its tag when it has one;
%% with none, a list is a tuple's values, a map its named ones, anything else one value.
bv_test_arg_(V, Test) ->
    case maps:find(<<"ty">>, Test) of
        {ok, T} when T =/= null ->
            A_ = case bv_lone_tag_(T) orelse is_map(T) of true -> [V]; false -> V end,
            %% Off the wire, as a message's args come in (bv_unwire_payload).
            {bv_arg, (bv_mod_()):bv_unwire_payload(#{<<"ty">> => T}, A_), T};
        _ when is_list(V) -> V;
        _ when is_map(V) -> [V];
        _ -> bv_arg_(V)
    end.
%% A handler run on a call's arg: Fun(Message, Arg).
bv_run_arg_(Fun, Arg) -> {M_, P_} = bv_arg_in_(Arg, #{}), Fun(M_, P_).
%% A handler's arg again as a call's, by the tag its message holds.
bv_arg_out_(Msg, P) ->
    case is_map(Msg) andalso maps:find(<<"ty">>, Msg) of
        {ok, T} when is_map_key(bv_by_value_, Msg) -> {bv_varg, P, T};
        {ok, T} -> {bv_arg, P, T};
        _ -> P
    end.
%% A reply as a message holds it, with its tag.
bv_re_(Re, Ty) -> {bv_re, Re, Ty}.
%% A reply's values as they come (a self_send_re's).
bv_re_of_({bv_re, R, _}) -> R;
bv_re_of_(R) -> R.
%% A reply's first value, or null for none.
bv_re_one_(R) -> case bv_object_pack(R) of {[V_ | _], _} -> V_; _ -> null end.

%% An arg tuple's values, {Positionals, Named}, from it as held (a list) and its ty entry: one
%% value's tag alone, named values' only a map; split by a tuple's tags. With none, a map alone
%% without a type is the named part. No args is #{} or []. A Tuple already bound is as it is.
bv_arg_vals_({Pos, Named} = O, _) when is_list(Pos), is_list(Named) -> O;
bv_arg_vals_(P, _) when P =:= []; P =:= #{} -> {[], []};
bv_arg_vals_([V], T) when is_map(T), is_map(V), not is_map_key(<<"__type">>, V) -> {[], bv_kw_(V)};
bv_arg_vals_([V], T) when T =/= null, T =/= undefined -> {[V], []};
bv_arg_vals_([V], _) when is_map(V), not is_map_key(<<"__type">>, V) -> {[], bv_kw_(V)};
bv_arg_vals_(P, T) when is_list(P), is_list(T), T =/= [] -> bv_object_tagged(P, T);
bv_arg_vals_(P, _) when is_list(P) -> {P, []}.

%% A reply's values, {Positionals, Named}, from it as held and its tag: one value when the tag
%% is a value's own (notes/wire-one-slot-inside-2026-12-10.md); split by a tuple's tags; with
%% none, a list is positionals, a map without a type the named part, and anything else one
%% value. A Tuple already bound is as it is.
bv_tuple_vals_({Pos, Named} = O, _) when is_list(Pos), is_list(Named) -> O;
bv_tuple_vals_(Re, Ty) ->
    case bv_lone_tag_(Ty) of
        true -> {[Re], []};
        false when is_list(Re), is_list(Ty), Ty =/= [] -> bv_object_tagged(Re, Ty);
        false when is_map(Re), is_map(Ty) -> {[], bv_kw_(Re)};
        %% Named values only, their tags as a tuple's slot holds them: [#{…}].
        false when is_map(Re), is_list(Ty), length(Ty) =:= 1, is_map(hd(Ty)) -> {[], bv_kw_(Re)};
        %% Untagged by design: nothing (a void reply, null), and a self-return, which the parent
        %% that made this actor tags with its class.
        false when Re =:= null; Re =:= [] -> {[], []};
        false when Re =:= <<"#<:>">> -> {[Re], []};
        false -> erlang:error({bv_untyped_tuple, Re, Ty})
    end.

%% A reply's values as one Tuple, by the tags it came with (bv_response_).
bv_object_reply_(R) -> bv_object_pack(R).

%% An op's arg split by its tag (notes/object-model-2026-12-02.md). With no tag, by the
%% function's own shape: \`Named\`, whether it takes named params.
bv_object_args(Payload, Message, Named) ->
    case is_map(Message) andalso maps:find(<<"ty">>, Message) of
        {ok, T} when T =/= null -> bv_arg_vals_(Payload, T);
        _ when is_list(Payload) -> bv_object_shaped(Payload, Named);
        %% No args: nothing to tag.
        _ when Payload =:= #{} -> {[], []};
        _ -> erlang:error({bv_untyped_args, Payload})
    end.

%% Values split by a tuple's tags: a tag is never a map, so a trailing map is the named ones'.
bv_object_tagged(Payload, T) when is_list(Payload), is_map(T) ->
    {[], case Payload of [M | _] when is_map(M) -> bv_kw_(M); _ -> [] end};
bv_object_tagged(Payload, T) when is_list(Payload), is_list(T), T =/= [] ->
    case is_map(lists:last(T)) andalso length(Payload) =:= length(T) of
        true -> {lists:droplast(Payload), bv_kw_(lists:last(Payload))};
        false -> {Payload, []}
    end;
bv_object_tagged(Payload, T) -> bv_tuple_vals_(Payload, T).

%% Values of a known shape: the last is the named ones exactly when \`Named\`.
bv_object_shaped([_ | _] = Payload, true) ->
    case lists:last(Payload) of
        M when is_map(M) -> {lists:droplast(Payload), bv_kw_(M)};
        _ -> {Payload, []}
    end;
%% By the function's own params: an arg list's values positional when it takes no named ones; a
%% map alone, the named ones of one that takes only those.
%% No args: nothing.
bv_object_shaped(M, _) when M =:= #{} -> {[], []};
bv_object_shaped(Payload, false) when is_list(Payload) -> {Payload, []};
bv_object_shaped(M, true) when is_map(M), not is_map_key(<<"__type">>, M) -> {[], bv_kw_(M)};
bv_object_shaped(Payload, _) -> bv_object_pack(Payload).

%% Tuples as one: their positionals in order, their named fields together. A name two of
%% them give: the last wins.
bv_object_merge(Parts) ->
    lists:foldl(fun(Part, {AccPos, AccNamed}) ->
        {Pos, Named} = bv_object_pack(Part),
        {AccPos ++ Pos, bv_kw_merge_(AccNamed, Named)}
    end, {[], []}, Parts).

%% A tuple without its first Skip positionals and the fields Names names: a named rest
%% (\`:k, ...rest = a\`).
bv_object_rest(V, Skip, Names) ->
    {Pos, Named} = bv_object_pack(V),
    {lists:nthtail(min(Skip, length(Pos)), Pos), bv_kw_without_(Names, Named)}.

%% A field read on a value nothing types (a reply, say), as JS reads one: a
%% field of a map or of a Tuple's named slot, and null for anything else.
bv_dot_(K, M) when is_map(M) -> maps:get(K, M, null);
bv_dot_(K, {Pos_, Named_}) when is_list(Pos_), is_list(Named_) -> bv_kw_get_(K, Named_, null);
bv_dot_(_, _) -> null.

%% A reply that may hold nothing, as a List function's value: its one value, nothing ([]),
%% or the tuple as held.
bv_re_held_(R) -> case bv_object_pack(R) of {[V], []} -> V; {[], []} -> []; O -> O end.
bv_object_one({[V], _}) -> V;
bv_object_one({Pos, _}) when is_list(Pos) -> error({arity, length(Pos)});
bv_object_one(V) -> V.
%% A one-value bind is a destructure of one value: short of it, or past it, it fails naming the
%% bind as written (a bind through \`as\` binds asraw<n>_<name> first, src/as_check.js).
bv_object_one({[V], _}, _) -> V;
bv_object_one({Pos, _}, Name) when is_list(Pos) ->
    error({bv_as, iolist_to_binary([<<"'">>, bv_bound_name_(Name), <<"': the destructure got ">>, integer_to_binary(length(Pos)), <<" values for 1">>])});
bv_object_one(V, _) -> V.
bv_bound_name_(<<"asraw", Rest/binary>> = Name) ->
    case binary:split(Rest, <<"_">>) of
        [N, Written] when N =/= <<>> -> case lists:all(fun(C) -> C >= $0 andalso C =< $9 end, binary_to_list(N)) of true -> Written; false -> Name end;
        _ -> Name
    end;
bv_bound_name_(Name) -> Name.

%% ── Instance processes ──────────────────────────────────────────────────
%% Read a key from an instance's process dict; call one of its handlers.
bv_inst_get_(Pid, Key) when is_pid(Pid) ->
    Ref_ = make_ref(),
    Pid ! {bv_get, self(), Key, Ref_},
    receive {bv_reply, Ref_, V_} -> V_ after 5000 -> null end;
bv_inst_get_(_, _) -> null.
%% A handler's exception, which its caller gets as \`ex\`: told on stderr too, one line of JSON
%% after \`bv-fault \`, for a host to keep (wire's fault log): the module, the op, the message
%% and why, with the stack.
bv_fault_(Op, Message, Class, Reason, Stack) ->
    Why_ = unicode:characters_to_binary(io_lib:format("~p:~p", [Class, Reason])),
    Where_ = unicode:characters_to_binary(io_lib:format("~p", [Stack])),
    Fault_ = #{<<"mod">> => atom_to_binary(get(bv_mod), utf8), <<"op">> => Op, <<"reason">> => Why_, <<"stack">> => Where_},
    Line_ = try json_encode(Fault_#{<<"message">> => Message}) catch _:_ -> json_encode(Fault_) end,
    io:put_chars(standard_error, [<<"bv-fault ">>, Line_, $\n]).
%% Run a handler in an instance's loop. A failure is reported to the caller and
%% the instance lives on: a failed \`as\` keeps its message.
bv_guard_(F) ->
    try F()
    catch error:{bv_as, Msg_} -> {bv_failed, Msg_};
          _:_ -> {bv_failed, <<"error">>}
    end.
%% A call within the actor. A failed \`as\` keeps its message only on the handler it happened in.
bv_call_self_(F) ->
    try F()
    catch error:{bv_as, _} -> error(bv_call_failed)
    end.
%% The file actor a class reads cells from (see src/outer_reads.js): a class has it
%% from whoever spawned it, and the file actor is its own.
bv_outer_() -> case get(bv_outer_) of undefined -> self(); O_ -> O_ end.
%% The scope a request is sent from, under the address of the actor it's sent in.
bv_from_(Scope) -> case get(bv_scope_at_) of undefined -> Scope; A_ -> <<A_/binary, Scope/binary>> end.
%% Message ids. Each actor numbers its own: a reply is matched by its \`to\` and its
%% id (notes/from-names-the-sending-scope-2026-11-29.md).
bv_seq_ref_() -> case get(bv_seq_ref_) of undefined -> R_ = atomics:new(1, []), put(bv_seq_ref_, R_), R_; R_ -> R_ end.
%% Every id an actor waits on or subscribes under is drawn here, one sequence, so a call's, a
%% dependency's and a subscription's never coincide (each keys {pending_subscribe, Id}).
bv_next_seq_() -> atomics:add_get(bv_seq_ref_(), 1, 1).
%% The actors a class is declared in, innermost first, each {Class, Pid}. The file
%% actor is the last, and its class is <<>>.
bv_chain_() -> case get(bv_chain_) of undefined -> []; C_ -> C_ end.
bv_my_class_() -> case get(bv_self_class_) of undefined -> <<>>; C_ -> C_ end.
%% What a class constructed here starts with. Its chain is this actor and the ones it's
%% declared in, from the one of class Enclosing out.
%% Its second slot is the scope of the actor that builds it, for one built inside an
%% instance (bv_scope_under_).
bv_outer_ctx_(Enclosing) -> {bv_outer_(), get(bv_scope_at_), bv_chain_from_(Enclosing, [{bv_my_class_(), self()} | bv_chain_()])}.
bv_chain_from_(_, [Last_]) -> [Last_];
bv_chain_from_(E_, [{E_, _} | _] = C_) -> C_;
bv_chain_from_(E_, [_ | T_]) -> bv_chain_from_(E_, T_).
%% A class that reads its construction's from (\`*(x)(:fr)\`) is handed it with its outer.
bv_adopt_outer_({bv_req_from, From, Outer}) -> put(bv_req_from_, From), bv_adopt_outer_(Outer);
%% The actor that built it and holds it, \`{Class, Pid}\`: where a call through a function value that
%% isn't its own goes (bv_rooted_send_).
bv_adopt_outer_({bv_holder, Holder, Outer}) -> put(bv_holder_, Holder), bv_adopt_outer_(Outer);
bv_adopt_outer_({Pid, Scope, Chain}) -> put(bv_outer_, Pid), put(bv_chain_, Chain), put(bv_scope_parent_, Scope).
%% A singleton's scope is its label under the scope of the actor that built it.
bv_scope_under_(Label) ->
    P_ = case get(bv_scope_parent_) of B_ when is_binary(B_) -> B_; _ -> <<>> end,
    put(bv_scope_at_, <<P_/binary, Label/binary>>),
    ok.
bv_pending_cells_(Tokens) -> [put({bv_pending_, T_}, []) || T_ <- Tokens], ok.
%% A class constructed without waiting for it; the end of the block waits.
bv_join_(Pid) ->
    put(bv_joins_, [Pid | case get(bv_joins_) of undefined -> []; J_ -> J_ end]),
    Pid.

%% ── Stdin ───────────────────────────────────────────────────────────────
%% The file actor is stdin's one reader. It asks for a line without blocking (the io
%% protocol's own request), so it can serve its classes while it waits, and it hands
%% each reply on to whoever is waiting for it. Its classes never read stdin: a class
%% waiting on a reply asks its file actor for it (bv_await_line_).
%% At most one request is out at a time, and only while someone wants a line.
bv_want_line_() ->
    case get(bv_line_ref_) of
        undefined ->
            Ref_ = make_ref(),
            group_leader() ! {io_request, self(), Ref_, {get_line, unicode, ""}},
            put(bv_line_ref_, Ref_);
        _ -> ok
    end.
%% A line has come. A reply a class is waiting on goes to that class (handed); the
%% file actor gets anything else (a blank line is taken).
bv_take_line_(Ref, Data) ->
    case get(bv_line_ref_) of
        Ref ->
            erase(bv_line_ref_),
            case Data of
                eof -> bv_lines_end_(), eof;
                {error, _} -> bv_lines_end_(), eof;
                _ ->
                    case unicode:characters_to_binary(string:trim(Data)) of
                        <<>> -> taken;
                        Bin_ ->
                            bv_take_wire_(json_decode(Bin_))
                    end
            end;
        _ -> taken
    end.
%% A call as it crosses the wire (notes/wire-op-call-object-2026-12-15.md): the bare name, or a
%% one-key map, its key the name, its value the arg tuple collapsed as a reply is. Inside, a
%% message holds [Args, Name]. A message off the wire with its call (and its test's) as held, or
%% refused: an error naming what's malformed.
bv_take_wire_(Raw_) ->
    case bv_op_in_(Raw_) of
        {bv_refused, Key_, Code_} ->
            case maps:get(<<"id">>, Raw_, undefined) of
                undefined -> ok;
                Id_ ->
                    Fr_ = case maps:get(<<"to">>, Raw_, <<>>) of T_ when is_binary(T_), T_ =/= <<>> -> #{<<"fr">> => T_}; _ -> #{} end,
                    io:put_chars([json_line_(Fr_#{<<"id">> => Id_, <<"ex">> => #{Key_ => Code_}, <<"to">> => bv_to_addr_(maps:get(<<"fr">>, Raw_, <<>>))}), $\n])
            end,
            taken;
        M_ -> bv_take_message_(M_)
    end.
bv_op_in_(M) when is_map(M) ->
    case bv_op_in_op_(maps:get(<<"op">>, M, undefined), maps:get(<<"ty">>, M, undefined)) of
        {bv_refused, _, _} = R_ -> R_;
        undefined -> bv_op_in_test_(M);
        Op_ -> bv_op_in_test_(M#{<<"op">> => Op_})
    end;
bv_op_in_(M) -> M.
bv_op_in_test_(#{<<"test">> := #{<<"op">> := _} = T} = M) ->
    case bv_op_in_(T) of
        {bv_refused, _, _} = R_ -> R_;
        T2_ -> M#{<<"test">> => T2_}
    end;
bv_op_in_test_(M) -> M.
%% The args read by ty: a lone tag one value. One value in brackets is never a value's form (a
%% List of one travels as its element).
bv_op_in_op_(undefined, _) -> undefined;
bv_op_in_op_(Op, _) when is_list(Op) ->
    {bv_refused, case Op of [_ | _] -> case lists:last(Op) of N_ when is_binary(N_) -> N_; _ -> <<"op">> end; _ -> <<"op">> end, <<"bad_op">>};
bv_op_in_op_(Op, Ty) when is_map(Op) ->
    case maps:to_list(Op) of
        [{Name_, [_]}] -> {bv_refused, Name_, <<"op_one_bracketed">>};
        [{Name_, X_}] when is_list(X_) ->
            case Ty =/= undefined andalso Ty =/= null andalso bv_lone_tag_(Ty) of
                true -> [[X_], Name_];
                false when X_ =:= [] -> {bv_refused, Name_, <<"op_no_args">>};
                false -> [X_, Name_]
            end;
        [{Name_, X_}] -> [[X_], Name_];
        _ -> {bv_refused, <<"op">>, <<"op_keys">>}
    end;
bv_op_in_op_(Op, _) -> Op.
%% A held call as the wire takes it; any other op as it is.
bv_op_out_(#{<<"op">> := [Args_, Name_]} = M) when is_list(Args_), is_binary(Name_) ->
    case Args_ of
        [] -> maps:remove(<<"ty">>, M#{<<"op">> => Name_});
        [A_] -> M#{<<"op">> => #{Name_ => A_}};
        _ -> M#{<<"op">> => #{Name_ => Args_}}
    end;
bv_op_out_(M) -> M.
%% A message's line on the wire.
json_line_(M) -> json_encode(bv_op_out_(M)).
%% A message off the wire (bv_mark_bad_). A reply holding a bracketed
%% one-slot tuple is malformed: its re is bv_malformed, which fails whatever waits on it; a
%% request holding one is refused where it is dispatched (bv_bad_tuple_).
bv_take_message_(Raw_) ->
    case bv_mark_bad_(Raw_) of
        #{<<"re">> := bv_malformed} = M_ -> bv_take_message_in_(M_);
        M_ -> bv_take_message_in_(bv_text_in_msg_(M_))
    end.
bv_take_message_in_(Message_) ->
    Id_ = maps:get(<<"id">>, Message_, <<>>),
    IsReply_ = maps:is_key(<<"re">>, Message_) orelse maps:is_key(<<"ex">>, Message_),
    case IsReply_ andalso erase({bv_line_waiter, maps:get(<<"to">>, Message_, undefined), Id_}) of
        Pid_ when is_pid(Pid_) ->
            put(bv_line_waiters_, get(bv_line_waiters_) - 1),
            Pid_ ! {bv_line, Id_, Message_},
            handed;
        _ -> {line, Message_}
    end.
bv_lines_end_() ->
    [Pid_ ! {bv_line, Id_, eof} || {{bv_line_waiter, Id_}, Pid_} <- get()],
    ok.
%% A class waits on the reply to a message it sent from To: the reply to To with its
%% id. One that came already is handed over at once.
%% A reply's subscription key: a class's subscription posted by us, under the scope the reply is
%% to (bv_outer_post_), else its id.
bv_reply_sub_key_(Message, Id) ->
    case maps:get(<<"to">>, Message, undefined) of
        To_ when is_binary(To_) -> case get({pending_subscribe, {To_, Id}}) of undefined -> Id; _ -> {To_, Id} end;
        _ -> Id
    end.
bv_add_line_waiter_(Pid, To, Id) ->
    case lists:partition(fun({line, M_}) -> bv_reply_to_(M_, To, Id); (_) -> false end, bv_line_q_()) of
        {[{line, M_} | _], Rest_} -> put(bv_line_q_, Rest_), Pid ! {bv_line, Id, M_};
        _ ->
            put({bv_line_waiter, To, Id}, Pid),
            put(bv_line_waiters_, case get(bv_line_waiters_) of undefined -> 1; N_ -> N_ + 1 end),
            bv_want_line_()
    end.
%% Whether M is the reply to the message sent from To with id Id. A reply that names
%% no \`to\` is the one with that id.
bv_reply_to_(M, To, Id) ->
    bv_is_reply_(M) andalso maps:get(<<"id">>, M, <<>>) =:= Id
        andalso (case maps:get(<<"to">>, M, undefined) of undefined -> true; T_ -> T_ =:= To end).
bv_line_waiters_() -> case get(bv_line_waiters_) of undefined -> 0; N_ -> N_ end.
%% A line that came while the file actor waited on something else: it keeps it for
%% its own loop, and asks for another if a class is still waiting.
%% A line handed to a class while we answer a delegated call or callback: the next is
%% asked for once that answer is out (as the answer ends), so whoever reads our output
%% sees what the line led to before we ask for more.
bv_line_aside_(Ref, Data) ->
    Took_ = bv_take_line_(Ref, Data),
    case Took_ of
        taken -> ok;
        handed -> ok;
        %% A delegated call or a callback (\`as\`) is answered now: the class block it's
        %% for may be what this wait is waiting on (notes/wire-extend-and-as-2026-11-20.md).
        {line, #{<<"op">> := _, <<"as">> := _} = M_} ->
            put(bv_answering_, bv_answering_() + 1),
            try (bv_mod_()):dispatch(M_) after put(bv_answering_, bv_answering_() - 1) end;
        %% So is a request to an instance of ours (\`:~Box:1\`): it may be what this wait
        %% is waiting on, as when a host reads a reactive hole of the element it is making.
        {line, #{<<"op">> := _, <<"to">> := <<":~", _/binary>>} = M_} ->
            put(bv_answering_, bv_answering_() + 1),
            try (bv_mod_()):dispatch(M_) after put(bv_answering_, bv_answering_() - 1) end;
        L_ -> put(bv_line_q_, bv_line_q_() ++ [L_])
    end,
    case bv_line_waiters_() > 0 andalso not (Took_ =:= handed andalso bv_answering_() > 0) of true -> bv_want_line_(); false -> ok end.
bv_answering_() -> case get(bv_answering_) of undefined -> 0; N_ -> N_ end.
bv_line_q_() -> case get(bv_line_q_) of undefined -> []; Q_ -> Q_ end.
bv_is_reply_(M) -> maps:is_key(<<"re">>, M) orelse maps:is_key(<<"ex">>, M).
bv_reply_kind_(M) -> case maps:is_key(<<"re">>, M) of true -> {re, M}; false -> {ex, M} end.
%% A call into a class that nothing waits on, such as a subscription callback.
bv_launch_(Pid, Op, Payload) ->
    Id_ = integer_to_binary(bv_next_seq_()),
    Pid ! {bv_dispatch, self(), Op, Payload, Id_},
    put(bv_launched_, [Id_ | bv_launched_()]),
    ok.
bv_launched_() -> case get(bv_launched_) of undefined -> []; L_ -> L_ end.
bv_landed_(Id) -> put(bv_launched_, lists:delete(Id, bv_launched_())).

%% An actor made by \`#new\` has its own address, kept here so it can be reached.
%% Its address relative to us is #<:C:N>.
bv_publish_(Class, Pid) ->
    %% Published once: as it's made (a class that builds a layer, or is one), or here.
    case get({bv_addr_of, Pid}) of
        undefined -> bv_publish_new_(Class, Pid);
        At_ -> <<"#<:", At_/binary, ">">>
    end.
%% An actor of ours being built asks for its address (bv_birth_ask_): published at once
%% for one that builds a layer (Early) or is one (a pending layer context, which it
%% takes). Else it has it from now, the scope its construction sends from, and is
%% published when \`new\` replies or it first leaves; a reply to it reaches it meanwhile.
bv_answer_birth_(From, Sel, Early, Ref, Class, Chain) ->
    Layer_ = case Sel of none -> undefined; _ -> erase(bv_pending_layer_) end,
    case Early orelse Layer_ =/= undefined of
        false -> From ! {bv_reply, Ref, {bv_born_(Class, Chain, From), undefined}};
        true ->
            N_ = case get({bv_inst_seq, Sel}) of undefined -> 1; C_ -> C_ + 1 end,
            put({bv_inst_seq, Sel}, N_),
            Addr_ = <<Sel/binary, ":", (integer_to_binary(N_))/binary>>,
            put({bv_instance, Addr_}, From),
            put({bv_addr_of, From}, Addr_),
            put(bv_published_, [{Addr_, From} | bv_published_()]),
            %% A layer is its builder's alone: no one else reaches it.
            case Layer_ of {Owner_, _, _, _} -> put({bv_layer_owner, Addr_}, Owner_); _ -> ok end,
            From ! {bv_reply, Ref, {Addr_, Layer_}}
    end.
bv_layer_hidden_(Addr, From) ->
    case get({bv_layer_owner, Addr}) of undefined -> false; Owner_ -> Owner_ =/= From end.
bv_birth_ask_(Sel, Early) ->
    Ref_ = make_ref(),
    bv_outer_() ! {bv_birth, self(), Sel, Early, Ref_, bv_my_class_(), bv_chain_()},
    receive {bv_reply, Ref_, {Addr_, Layer_}} ->
        case Addr_ of none -> ok; _ -> put(bv_self_at_, <<":", Addr_/binary>>), put(bv_scope_at_, <<":", Addr_/binary>>) end,
        case Layer_ of undefined -> ok; _ -> put(bv_layer_ctx_, Layer_) end
    end.
%% The address an actor of ours has as it's made: where its class is declared, as
%% bv_wire_built_ publishes it, or none.
bv_born_(Class, Chain, Pid) ->
    Tokens_ = case (bv_mod_()):bv_class_site(Class) of
        {path, T_} -> T_;
        {in_instance, Path_} ->
            case bv_chain_addr_(Chain) of
                none -> none;
                At_ -> [self | Toks_] = bv_addr_split_(<<":", At_/binary>>), Toks_ ++ Path_
            end;
        _ -> none
    end,
    case Tokens_ of
        none -> none;
        _ ->
            Key_ = bv_addr_join_(Tokens_),
            N_ = case get({bv_inst_seq, Key_}) of undefined -> 1; C_ -> C_ + 1 end,
            put({bv_inst_seq, Key_}, N_),
            Addr_ = bv_addr_join_(Tokens_ ++ [integer_to_binary(N_)]),
            put({bv_born_of, Pid}, Addr_),
            put({bv_born, Addr_}, Pid),
            Addr_
    end.
bv_chain_addr_([{_, E_} | Rest_]) when is_pid(E_) ->
    case get({bv_addr_of, E_}) of
        undefined -> case get({bv_born_of, E_}) of undefined -> bv_chain_addr_(Rest_); B_ -> B_ end;
        A_ -> A_
    end;
bv_chain_addr_([_ | Rest_]) -> bv_chain_addr_(Rest_);
bv_chain_addr_(_) -> none.
%% Published at the address it was made with, if it has one.
bv_publish_born_(Pid, Else) ->
    case get({bv_born_of, Pid}) of
        undefined -> Else();
        Addr_ -> bv_publish_at_(Addr_, Pid), <<"#<:", Addr_/binary, ">">>
    end.
bv_publish_new_(Class, Pid) -> bv_publish_born_(Pid, fun() -> bv_publish_new_seq_(Class, Pid) end).
bv_publish_new_seq_(Class, Pid) ->
    N_ = case get({bv_inst_seq, Class}) of undefined -> 1; C_ -> C_ + 1 end,
    put({bv_inst_seq, Class}, N_),
    Addr_ = <<Class/binary, ":", (integer_to_binary(N_))/binary>>,
    bv_publish_at_(Addr_, Pid),
    <<"#<:", Addr_/binary, ">">>.
%% \`$new\` is answered by the class, relative to itself: #<:N>, tagged :. A class
%% of ours (Class, its label's token) we pass on under its label (#<:C:N>, :C),
%% as we translate what an actor of ours sends.
bv_new_reply_(Class, Pid) ->
    N_ = lists:last(binary:split(bv_to_addr_(bv_publish_(Class, Pid)), <<":">>, [global])),
    {bv_under_payload_(<<"#<:", N_/binary, ">">>, Class), bv_addr_under_(<<":">>, Class)}.
%% The same for an actor of our own class (a file with a \`*\` section): N, #<:N>.
bv_publish_own_(Pid) -> bv_publish_born_(Pid, fun() -> bv_publish_own_seq_(Pid) end).
bv_publish_own_seq_(Pid) ->
    N_ = case get({bv_inst_seq, own}) of undefined -> 1; C_ -> C_ + 1 end,
    put({bv_inst_seq, own}, N_),
    Addr_ = integer_to_binary(N_),
    bv_publish_at_(Addr_, Pid),
    <<"#<:", Addr_/binary, ">">>.
%% Publish an actor of ours under the tokens Addr: C:N for one made by #new, s
%% for a singleton. The public singletons it published itself go under it
%% (C:N:s), so a wire message reaches them from here.
bv_publish_at_(Addr, Pid) ->
    put({bv_instance, Addr}, Pid),
    put({bv_addr_of, Pid}, Addr),
    put(bv_published_, [{Addr, Pid} | bv_published_()]),
    Ref_ = make_ref(),
    Pid ! {bv_get, self(), bv_published_, Ref_},
    Under_ = receive {bv_reply, Ref_, U_} -> U_ end,
    [begin
        put({bv_instance, <<Addr/binary, ":", A_/binary>>}, P_),
        put({bv_addr_of, P_}, <<Addr/binary, ":", A_/binary>>)
     end || {A_, P_} <- case Under_ of undefined -> []; _ -> Under_ end],
    ok.
bv_published_() -> case get(bv_published_) of undefined -> []; L_ -> L_ end.
%% The actor a received to names: what reaches us is relative to us (:Box:1:x,
%% Box:1:x, bracketed or not), so the longest published address its tokens
%% start with.
bv_instance_at_(To) when is_binary(To) ->
    Toks_ = case catch bv_addr_split_(To) of [self | T_] -> T_; T_ when is_list(T_) -> T_; _ -> [] end,
    Found_ = [{A_, get({bv_instance, A_})} || N_ <- lists:seq(length(Toks_), 1, -1),
              A_ <- [bv_addr_join_(lists:sublist(Toks_, N_))],
              get({bv_instance, A_}) =/= undefined],
    case Found_ of [F_ | _] -> F_; [] -> none end;
bv_instance_at_(_) -> none.
%% The same for a message: \`$new\` to a class's own label (\`:C\`) builds one here,
%% though its members are published there.
bv_route_at_(<<"$new">>, To) when is_binary(To) ->
    Toks_ = case catch bv_addr_split_(To) of [self | T_] -> T_; T_ when is_list(T_) -> T_; _ -> [] end,
    case bv_instance_at_(To) of
        {A_, _} = F_ -> case bv_addr_join_(Toks_) =:= A_ of true -> none; false -> F_ end;
        none -> none
    end;
bv_route_at_(_, To) -> bv_instance_at_(To).
%% An actor's class tag from its address: C:N is of :C; N alone is of ours, :
%% (a file with a \`new\`). A singleton (s, C:N:s) is a declared actor: no \`new\`
%% built it, so it's \`*\`.
bv_addr_class_(Addr) ->
    case re:run(Addr, <<"^[0-9]+$">>) of
        {match, _} -> <<":">>;
        nomatch -> bv_addr_class_named_(Addr)
    end.
bv_addr_class_named_(Addr) ->
    case re:run(Addr, <<":[0-9]+$">>) of
        {match, [{P_, _}]} -> <<":", (binary:part(Addr, 0, P_))/binary>>;
        nomatch -> <<"*">>
    end.
%% An actor we published, named by its address (#<:C:N>, its number last): its process. Any
%% other value is itself, an address of no instance (an actor's own, a grant) included.
bv_held_pid_(<<"#<:", _/binary>> = A) ->
    case re:run(A, <<":[0-9]+>$">>) of
        nomatch -> A;
        _ -> case bv_instance_at_(bv_to_addr_(A)) of {_, P_} -> P_; none -> A end
    end;
bv_held_pid_(V) -> V.
%% A reply leaving for the wire names an actor we published by its address.
bv_wire_own_(P) when is_pid(P) -> case get({bv_addr_of, P}) of undefined -> bv_wire_built_(P); A_ -> <<"#<:", A_/binary, ">">> end;
bv_wire_own_(L) when is_list(L) -> [bv_wire_own_(X) || X <- L];
bv_wire_own_(M) when is_map(M) -> maps:map(fun(_, X) -> bv_wire_own_(X) end, M);
bv_wire_own_(V) -> V.
%% An actor of a class of ours built here (not by \`$new\`) is published as it
%% first leaves, where its class is declared, whoever built it: the class's path,
%% or for a class declared in an instance, the address of the nearest actor in its
%% chain (the actors it's declared in, innermost first) that has one, published
%% first, then the path down to it. Its process says which class it is.
bv_wire_built_(P) -> bv_publish_born_(P, fun() -> bv_wire_built_site_(P) end).
bv_wire_built_site_(P) ->
    case (bv_mod_()):bv_class_site(bv_ask_(P, bv_self_class_)) of
        {path, Tokens_} -> bv_publish_built_(Tokens_, P);
        {in_instance, Path_} ->
            case bv_first_addr_(bv_ask_(P, bv_chain_)) of
                none -> P;
                At_ ->
                    [self | Toks_] = bv_addr_split_(bv_to_addr_(At_)),
                    bv_publish_built_(Toks_ ++ Path_, P)
            end;
        _ -> P
    end.
bv_first_addr_([{_, E_} | Rest_]) when is_pid(E_) ->
    case bv_wire_own_(E_) of
        <<"#<:", _/binary>> = A_ -> A_;
        _ -> bv_first_addr_(Rest_)
    end;
bv_first_addr_([_ | Rest_]) -> bv_first_addr_(Rest_);
bv_first_addr_(_) -> none.
bv_ask_(P, Key) ->
    Ref_ = make_ref(),
    P ! {bv_get, self(), Key, Ref_},
    receive {bv_reply, Ref_, V_} -> V_ end.
bv_publish_built_(Tokens, P) ->
    Key_ = bv_addr_join_(Tokens),
    N_ = case get({bv_inst_seq, Key_}) of undefined -> 1; C_ -> C_ + 1 end,
    put({bv_inst_seq, Key_}, N_),
    Addr_ = bv_addr_join_(Tokens ++ [integer_to_binary(N_)]),
    bv_publish_at_(Addr_, P),
    <<"#<:", Addr_/binary, ">">>.
%% A message we send: an actor of ours in its args is named by us, with its type,
%% as it leaves. The file actor publishes; an actor of ours sends as it is.
bv_wire_out_(#{<<"op">> := [Args | [_ | _] = Rest]} = Msg) ->
    case get(bv_self_class_) of
        undefined ->
            Ty0_ = maps:get(<<"ty">>, Msg, null),
            M_ = Msg#{<<"op">> => [bv_wire_own_(Args) | Rest]},
            %% Each value's own tag, the tags reduced again.
            Tags_ = bv_arg_tags_(Args, Ty0_),
            case bv_wire_own_ty_(Args, Tags_) of
                Tags_ -> M_;
                T2_ -> M_#{<<"ty">> => bv_reduce_ty_(T2_)}
            end;
        _ -> Msg
    end;
bv_wire_out_(Msg) -> Msg.
%% A reply's types, for one carrying an actor we published: its class's address,
%% as \`$new\` answers with. Its other slots keep their type, or take their value's. One value,
%% by its tag alone or with none, is its own slot.
%% Named values alone, their map, by their tags' map.
bv_wire_own_ty_(Re, Ty) when is_map(Re), not is_map_key(<<"__type">>, Re), (is_map(Ty) orelse Ty =:= null) ->
    case bv_wire_own_tys_([Re], case Ty of null -> null; _ -> [Ty] end) of [T_] -> T_; T_ -> T_ end;
bv_wire_own_ty_(Re, Ty) when not is_list(Re); Ty =/= null andalso Ty =/= undefined andalso not is_list(Ty) ->
    case is_pid(Re) andalso get({bv_addr_of, Re}) =/= undefined of
        true -> bv_addr_class_(get({bv_addr_of, Re}));
        false -> Ty
    end;
bv_wire_own_ty_(Re, Ty) when is_list(Re) ->
    case bv_lone_tag_(Ty) of true -> Ty; false -> bv_wire_own_tys_(Re, Ty) end;
bv_wire_own_ty_(_, Ty) -> Ty.
bv_wire_own_tys_(Re, Ty) ->
    Own = fun(V) -> is_pid(V) andalso get({bv_addr_of, V}) =/= undefined end,
    Named = fun(V) -> is_map(V) andalso not maps:is_key(<<"__type">>, V) end,
    case lists:any(fun(V) -> Own(V) orelse (Named(V) andalso lists:any(Own, maps:values(V))) end, Re) of
        false -> Ty;
        true ->
            Slot = fun(V, T) ->
                case Own(V) of
                    true -> bv_addr_class_(get({bv_addr_of, V}));
                    false when T =:= undefined; T =:= null -> bv_ty_of(V, []);
                    false -> T
                end
            end,
            TyAt = fun(I) -> case is_list(Ty) andalso length(Ty) >= I of true -> lists:nth(I, Ty); false -> undefined end end,
            {Out_, _} = lists:mapfoldl(fun(V, I) ->
                T_ = TyAt(I),
                {case Named(V) of
                    true -> maps:map(fun(K, X) -> Slot(X, case is_map(T_) of true -> maps:get(K, T_, undefined); false -> undefined end) end, V);
                    false -> Slot(V, T_)
                end, I + 1}
            end, 1, Re),
            Out_
    end.
%% A child's "me" (#<:>) as one slot of several: its parent swaps in what it knows
%% the child as, at any depth. The matching ty slot holds :*, "my class".
bv_swap_self_(<<"#<:>">>, With) -> With;
bv_swap_self_(L, With) when is_list(L) -> [bv_swap_self_(X, With) || X <- L];
bv_swap_self_(M, With) when is_map(M) -> maps:map(fun(_, X) -> bv_swap_self_(X, With) end, M);
bv_swap_self_(V, _) -> V.
bv_swap_tag_(<<":*">>, Class) -> Class;
bv_swap_tag_(L, Class) when is_list(L) -> [bv_swap_tag_(X, Class) || X <- L];
bv_swap_tag_(M, Class) when is_map(M) -> maps:map(fun(_, X) -> bv_swap_tag_(X, Class) end, M);
bv_swap_tag_(T, _) -> T.
%% A constructor block failed: there's no actor, and whoever is constructing it is told.
bv_init_failed_() ->
    receive {bv_init_sync, From_} -> From_ ! {bv_init_failed, self()} end.
%% Run subscription callbacks for notifications an instance has sent us.
bv_drain_notify_() ->
    receive
        {bv_notify, SubId_, Re_} ->
            case get({pending_subscribe, SubId_}) of
                F_ when is_function(F_) -> F_(Re_);
                _ -> ok
            end,
            bv_drain_notify_()
    after 0 -> ok
    end.

%% A Tuple nested as one value of a reply: its wire form, if it is still the
%% packed {Pos, Named} pair.
bv_object_wire({Pos, Named}) when is_list(Pos), is_list(Named) -> structure_splat({Pos, Named});
bv_object_wire(V) -> V.
%% A Tuple param from a message: its entries split by its tag there (At: its index, or its
%% name), as an arg list is (bv_object_tagged).
bv_object_param_({Pos, Named} = O, _, _, _) when is_list(Pos), is_list(Named) -> O;
bv_object_param_(V, Message, At, Args) when is_map(Message) ->
    Tag = case maps:find(<<"ty">>, Message) of
        {ok, T} when T =/= null -> bv_arg_tag_(bv_arg_tags_(Args, T), At);
        _ -> null
    end,
    bv_tuple_vals_(V, Tag);
bv_object_param_(V, _, _, _) -> bv_object_pack(V).
%% One arg's tag in an arg list's tags: a trailing map is the named ones'.
bv_arg_tag_(T, K) when is_map(T), is_binary(K) -> maps:get(K, T, null);
bv_arg_tag_(T, K) when is_list(T), T =/= [], is_binary(K) ->
    case lists:last(T) of M when is_map(M) -> maps:get(K, M, null); _ -> null end;
bv_arg_tag_(T, I) when is_list(T), is_integer(I), I < length(T) ->
    case lists:nth(I + 1, T) of M when is_map(M), I + 1 =:= length(T) -> null; X -> X end;
bv_arg_tag_(_, _) -> null.
%% A message's positional arg's tag (bv_arg_tag_), from its args' tags.
bv_pos_tag_(Message, Pos, Named, I) ->
    Args_ = case Named of [] -> Pos; _ -> Pos ++ [maps:from_list(Named)] end,
    bv_arg_tag_(bv_arg_tags_(Args_, maps:get(<<"ty">>, Message, undefined)), I).
%% A Tuple's tags, its shape: each value's own, the named ones' last (its wire form's). One of
%% one positional value and no named part is that value, tagged alone.
bv_object_ty_({[V], []}) -> bv_ty_of(V, []);
bv_object_ty_({Pos, Named}) when is_list(Pos), is_list(Named) ->
    [bv_ty_of(V_, []) || V_ <- Pos] ++ case Named of
        [] -> [];
        _ -> [bv_kw_tys_(Named)]
    end;
bv_object_ty_(V) -> bv_ty_of(V, []).

%% A Tuple passed as a call's only arg, in its wire form and tagged by its shape (bv_object_ty_):
%% its entries are the args, as \`f((1, k: 2))\` is \`f(1, k: 2)\`.
bv_tuple_args_(W, T) when is_list(W), is_list(T) ->
    case bv_lone_tag_(T) of true -> [W]; false -> W end;
bv_tuple_args_(W, _) -> [W].

%% A Tuple's wire form: one positional value and no named part is that value.
structure_splat({Pos, Named0}) ->
    %% Its named part as the wire's object (a JSON object), from the keyword list it's held as.
    Named = maps:from_list(bv_kw_(Named0)),
    HasPos = length(Pos) > 0,
    HasNamed = map_size(Named) > 0,
    if
        HasPos andalso HasNamed -> Pos ++ [Named];
        length(Pos) =:= 1 -> hd(Pos);
        HasPos -> Pos;
        HasNamed -> Named;
        %% An empty Tuple's wire form is []; #{} and [#{}] are read as the same.
        true -> []
    end;
structure_splat(V) -> structure_splat(bv_object_pack(V)).

%% A Tuple as a reply: its wire form and its tags, each value's own as it was made.
bv_splat_reply_(V) ->
    O = bv_tuple_vals_(V, null),
    %% The tuple as held, its pair: its entries are made where the reply leaves (bv_out_).
    {O, case O of
        {[], []} -> null;
        {[], N_} -> bv_kw_tys_(N_);
        _ -> bv_object_ty_(O)
    end}.

%% A reply's tags from the args' (a spread of the handler's own args), as they came.
structure_splat_ty(TyFirst) when is_list(TyFirst), TyFirst =/= [] ->
    case bv_lone_tag_(TyFirst) of
        true -> TyFirst;
        false ->
            Last = lists:last(TyFirst),
            case is_map(Last) of
                true when length(TyFirst) =:= 1 -> Last;
                _ -> TyFirst
            end
    end;
structure_splat_ty([]) -> [];
structure_splat_ty(T) when is_binary(T) -> T;
structure_splat_ty(M) when is_map(M) -> M;
structure_splat_ty(_) -> null.

%% Whether an in-process actor (a process) is of the class whose start function
%% began it. Anything else, an address included, isn't judged here.
bv_pid_of_class_(V, Start) when is_pid(V) ->
    case erlang:process_info(V, initial_call) of
        {initial_call, {_, F, _}} -> atom_to_binary(F, utf8) =:= Start;
        _ -> true
    end;
bv_pid_of_class_(_, _) -> true.

%% Whether a message carries tags (ty) for its args. A call in this program is tagged by its
%% values as they are (bv_varg): it is picked by them.
bv_tagged_(Message) when is_map(Message) -> maps:is_key(<<"ty">>, Message) andalso not maps:is_key(bv_by_value_, Message);
bv_tagged_(_) -> false.

%% Whether an arg value with no tag on the message can be a param of type T. A
%% scalar member is judged by the value's kind; a declared type by the type a
%% typed value carries (__type). Any other type is not judged here. An absent
%% (optional) arg fits.
bv_value_fits('__bv_absent', _T) -> true;
bv_value_fits(V, T) ->
    lists:any(fun(M) -> bv_value_fits_one(V, string:trim(M)) end, binary:split(T, <<"|">>, [global])).
bv_value_fits_one(V, <<"Integer">>) -> is_integer(V);
bv_value_fits_one(V, <<"Text">>) -> is_binary(V);
bv_value_fits_one(V, <<"Boolean">>) -> is_boolean(V);
bv_value_fits_one(V, M) when M =:= <<"Float">>; M =:= <<"Decimal">> ->
    not is_binary(V) andalso not is_boolean(V) andalso V =/= null;
bv_value_fits_one(V, <<"null">>) -> V =:= null;
bv_value_fits_one(V, <<"List">>) -> is_list(V) orelse V =:= null;
bv_value_fits_one(V, M) ->
    case (bv_mod_()):bv_source_key(M) of
        undefined -> true;
        Want ->
            is_map(V) andalso case maps:find(<<"__type">>, V) of
                {ok, T} -> T =:= Want orelse (bv_mod_()):bv_type_name(T) =:= Want;
                error -> false
            end
    end.

%% An overload clause's guard for an in-process call: every arg value fits its param.
bv_values_fit(Pos, Named, PosTypes, NamedTypes) ->
    Nth = fun(I) -> case I =< length(Pos) of true -> lists:nth(I, Pos); false -> '__bv_absent' end end,
    lists:all(fun({I, T}) -> bv_value_fits(Nth(I), T) end, lists:zip(lists:seq(1, length(PosTypes)), PosTypes))
        andalso lists:all(fun({K, T}) -> bv_value_fits(bv_kw_get_(K, Named, '__bv_absent'), T) end, NamedTypes).

%% ── Truthiness ──────────────────────────────────────────────────────────────
is_truthy(false) -> false;
is_truthy(null) -> false;
is_truthy(_) -> true.

%% ── List helpers ────────────────────────────────────────────────────────────
brevity_map(null, _Fn) -> null;
brevity_map(List, Fn) -> lists:map(Fn, List).

brevity_foldl(null, _Init, _Fn) -> null;
brevity_foldl(List, Init, Fn) -> lists:foldl(Fn, Init, List).

brevity_foldl1(_Fn, null) -> null;
brevity_foldl1(_Fn, []) -> null;
brevity_foldl1(_Fn, [X]) -> X;
brevity_foldl1(Fn, [H|T]) -> lists:foldl(Fn, H, T).

%% The same, the fun given each element's index from 0 after the element.
brevity_map_ix(null, _Fn) -> null;
brevity_map_ix(List, Fn) -> lists:map(fun({X, I}) -> Fn(X, I) end, lists:zip(List, lists:seq(0, length(List) - 1))).

brevity_foldl_ix(null, _Init, _Fn) -> null;
brevity_foldl_ix(List, Init, Fn) -> brevity_foldl_ix_(List, Init, 0, Fn).

brevity_foldl1_ix(_Fn, null) -> null;
brevity_foldl1_ix(_Fn, []) -> null;
brevity_foldl1_ix(Fn, [H|T]) -> brevity_foldl_ix_(T, H, 1, Fn).

brevity_foldl_ix_(List, Init, From, Fn) ->
    {R, _} = lists:foldl(fun(X, {Acc, I}) -> {Fn(X, Acc, I), I + 1} end, {Init, From}, List),
    R.

%% Convert internal list to JSON-safe value ([] for empty)
list_to_json(null) -> [];
list_to_json([]) -> [];
list_to_json(L) when is_list(L) -> L.

%% The tag for a value whose slot is declared as a union or 'Anything': the member
%% the value is, else the value's own kind (a list: each element's). M is
%% [{Kind, Tag}]; <<"*">> is a member taken when no other matches.
%% A Tuple, held as its pair, is tagged with its shape (bv_object_ty_), never a name.
bv_ty_of({bv_dyn, _, T}, _) -> T;
bv_ty_of({Pos, Named} = V, _) when is_list(Pos), is_list(Named) -> bv_object_ty_(V);
bv_ty_of(V, M) ->
    K = bv_as_kind(V),
    Alt = case K of <<"Integer">> -> [<<"Float">>, <<"Decimal">>]; <<"null">> -> [<<"List">>]; _ -> [] end,
    %% A type's value already in its wire form is a list, or its named values' map: when the
    %% union's one member besides null is a type, that's what the value is (\`T | null\`, as
    %% \`List.find\` gives). An
    %% 'Anything' slot holds every type and no null: a List there is a List.
    Types_ = case lists:keymember(<<"null">>, 1, M) of true -> [E || {Ek, _} = E <- M, Ek =/= <<"null">>]; false -> [] end,
    case bv_ty_pick_([K | Alt] ++ [<<"*">>], M) of
        {ok, T} -> T;
        none when is_list(V), length(Types_) =:= 1 -> case Types_ of [{<<":", _/binary>>, T1}] -> T1; _ -> bv_list_ty_(V, [E || {Ek, _} = E <- M, Ek =/= <<"List">>]) end;
        none when is_list(V) -> bv_list_ty_(V, [E || {Ek, _} = E <- M, Ek =/= <<"List">>]);
        %% A Map's entries, each key and value tagged by its own kind.
        none when K =:= <<"Map">> ->
            Each_ = [E || {Ek, _} = E <- M, Ek =/= <<"Map">>],
            bv_map_tag_([[bv_ty_of(Key_, Each_), bv_ty_of(X_, Each_)] || {Key_, X_} <- brevity_map_entries(V)]);
        none when is_map(V), is_map_key(<<"__type">>, V) -> K;
        none when is_map(V), length(Types_) =:= 1 -> case Types_ of [{<<":", _/binary>>, T1}] -> T1; _ -> bv_kind_ty_(K, V) end;
        none -> bv_kind_ty_(K, V)
    end.
%% A List carries the List form, never its elements' tags alone: a plain list of tags is a
%% tuple's (notes/wire-one-slot-tuple-2026-12-09.md). Its elements' tags are by position, each
%% its own (bv_list_tag_).
bv_list_ty_(V, El) -> bv_list_tag_([bv_ty_of(X, El) || X <- V]).
bv_ty_pick_([], _) -> none;
bv_ty_pick_([K | Ks], M) ->
    case lists:keyfind(K, 1, M) of {_, T} -> {ok, T}; false -> bv_ty_pick_(Ks, M) end.

brevity_scalar_size(Bin) when is_binary(Bin) ->
    length(unicode:characters_to_list(Bin)).

brevity_grapheme_first(<<>>) -> <<>>;
brevity_grapheme_first(Bin) ->
    case string:next_grapheme(Bin) of
        [GC|_] -> unicode:characters_to_binary([GC]);
        _ -> <<>>
    end.

brevity_grapheme_last(<<>>) -> <<>>;
brevity_grapheme_last(Bin) ->
    Graphemes = brevity_grapheme_list(Bin),
    unicode:characters_to_binary([lists:last(Graphemes)]).

brevity_grapheme_list(Bin) ->
    brevity_grapheme_list(string:next_grapheme(Bin), []).
brevity_grapheme_list([], Acc) -> lists:reverse(Acc);
brevity_grapheme_list([GC|Rest], Acc) ->
    brevity_grapheme_list(string:next_grapheme(Rest), [GC|Acc]).

brevity_grapheme_slice(Bin, Start) ->
    Gs = brevity_grapheme_list(Bin),
    Sliced = lists:nthtail(Start, Gs),
    unicode:characters_to_binary(Sliced).
brevity_grapheme_slice(Bin, Start, End) ->
    Gs = brevity_grapheme_list(Bin),
    Sliced = lists:sublist(Gs, Start + 1, End - Start),
    unicode:characters_to_binary(Sliced).

brevity_grapheme_index_of(Bin, Sub) ->
    case bv_match_(Bin, Sub) of
        {Pos, _} -> string:length(binary:part(Bin, 0, Pos));
        nomatch -> -1
    end.

brevity_blob_first(<<>>) -> <<>>;
brevity_blob_first(<<B, _/binary>>) -> <<B>>.

brevity_blob_last(<<>>) -> <<>>;
brevity_blob_last(Bin) -> <<(binary:last(Bin))>>.

brevity_blob_reverse(Bin) ->
    brevity_blob_reverse(Bin, <<>>).
brevity_blob_reverse(<<>>, Acc) -> Acc;
brevity_blob_reverse(<<B, Rest/binary>>, Acc) ->
    brevity_blob_reverse(Rest, <<B, Acc/binary>>).

brevity_blob_index_of(Bin, Sub) ->
    case bv_match_(Bin, Sub) of
        {Pos, _} -> Pos;
        nomatch -> -1
    end.

brevity_blob_trim(Bin) ->
    brevity_blob_trim_end(brevity_blob_trim_start(Bin)).
brevity_blob_trim_start(<<C, Rest/binary>>) when C =:= $\\s; C =:= $\\t; C =:= $\\n; C =:= $\\r ->
    brevity_blob_trim_start(Rest);
brevity_blob_trim_start(Bin) -> Bin.
brevity_blob_trim_end(<<>>) -> <<>>;
brevity_blob_trim_end(Bin) ->
    case binary:last(Bin) of
        C when C =:= $\\s; C =:= $\\t; C =:= $\\n; C =:= $\\r ->
            brevity_blob_trim_end(binary:part(Bin, 0, byte_size(Bin) - 1));
        _ -> Bin
    end.

brevity_text_first(<<>>) -> <<>>;
brevity_text_first(Bin) ->
    [H|_] = unicode:characters_to_list(Bin),
    unicode:characters_to_binary([H]).

brevity_text_last(<<>>) -> <<>>;
brevity_text_last(Bin) ->
    L = unicode:characters_to_list(Bin),
    unicode:characters_to_binary([lists:last(L)]).

brevity_text_slice(Bin, Start) ->
    L = unicode:characters_to_list(Bin),
    unicode:characters_to_binary(lists:nthtail(Start, L)).
brevity_text_slice(Bin, Start, End) ->
    L = unicode:characters_to_list(Bin),
    unicode:characters_to_binary(lists:sublist(L, Start + 1, End - Start)).

%% take/from: clamp at receiver length. lists:sublist clamps naturally;
%% lists:nthtail does not, so the suffix variant clamps explicitly.
brevity_text_take(Bin, N) ->
    L = unicode:characters_to_list(Bin),
    Sz = length(L),
    Take = if N < 0 -> 0; N > Sz -> Sz; true -> N end,
    unicode:characters_to_binary(lists:sublist(L, Take)).
brevity_text_from(Bin, N) ->
    L = unicode:characters_to_list(Bin),
    Sz = length(L),
    Skip = if N < 0 -> 0; N > Sz -> Sz; true -> N end,
    unicode:characters_to_binary(lists:nthtail(Skip, L)).

brevity_blob_take(Bin, N) ->
    Sz = byte_size(Bin),
    Take = if N < 0 -> 0; N > Sz -> Sz; true -> N end,
    binary:part(Bin, 0, Take).
brevity_blob_from(Bin, N) ->
    Sz = byte_size(Bin),
    Skip = if N < 0 -> 0; N > Sz -> Sz; true -> N end,
    binary:part(Bin, Skip, Sz - Skip).

brevity_grapheme_take(Bin, N) ->
    Gs = brevity_grapheme_list(Bin),
    Sz = length(Gs),
    Take = if N < 0 -> 0; N > Sz -> Sz; true -> N end,
    unicode:characters_to_binary(lists:sublist(Gs, Take)).
brevity_grapheme_from(Bin, N) ->
    Gs = brevity_grapheme_list(Bin),
    Sz = length(Gs),
    Skip = if N < 0 -> 0; N > Sz -> Sz; true -> N end,
    unicode:characters_to_binary(lists:nthtail(Skip, Gs)).

%% A pattern the program gives may be "": it's found at the start. Split on, it gives the value's
%% units (a Text's scalars, a grapheme Text's graphemes, a Blob's bytes), none for an empty value.
%% Replaced, it goes before each unit and at the end.
bv_match_(_Bin, <<>>) -> {0, 0};
bv_match_(Bin, Sub) -> binary:match(Bin, Sub).
bv_replace_all_(Bin, <<>>, Rep, Unit) -> iolist_to_binary([[Rep, U] || U <- bv_units_(Unit, Bin)] ++ [Rep]);
bv_replace_all_(Bin, Sub, Rep, _) -> binary:replace(Bin, Sub, Rep, [global]).
bv_replace_first_(Bin, <<>>, Rep) -> <<Rep/binary, Bin/binary>>;
bv_replace_first_(Bin, Sub, Rep) -> binary:replace(Bin, Sub, Rep).
bv_split_(Bin, <<>>, Unit) -> bv_units_(Unit, Bin);
bv_split_(Bin, Sub, _) -> binary:split(Bin, Sub, [global]).
bv_units_(text, Bin) -> [unicode:characters_to_binary([C]) || C <- unicode:characters_to_list(Bin)];
bv_units_(grapheme, Bin) -> [unicode:characters_to_binary([G]) || G <- brevity_grapheme_list(Bin)];
bv_units_(blob, Bin) -> [<<B>> || <<B>> <= Bin].

brevity_text_contains(Bin, Sub) ->
    bv_match_(Bin, Sub) =/= nomatch.

brevity_text_starts_with(Bin, Prefix) ->
    N = byte_size(Prefix),
    case Bin of <<Prefix:N/binary, _/binary>> -> true; _ -> false end.

brevity_text_ends_with(Bin, Suffix) ->
    N = byte_size(Suffix),
    S = byte_size(Bin) - N,
    case S >= 0 of true -> binary:part(Bin, S, N) =:= Suffix; false -> false end.

brevity_text_index_of(Bin, Sub) ->
    case bv_match_(Bin, Sub) of
        {Pos, _} -> length(unicode:characters_to_list(binary:part(Bin, 0, Pos)));
        nomatch -> -1
    end.

brevity_text_before(Bin, Sub) ->
    case bv_match_(Bin, Sub) of
        {Pos, _} -> binary:part(Bin, 0, Pos);
        nomatch -> Bin
    end.

brevity_text_after(Bin, Sub) ->
    case bv_match_(Bin, Sub) of
        {Pos, Len} -> binary:part(Bin, Pos + Len, byte_size(Bin) - Pos - Len);
        nomatch -> <<>>
    end.

brevity_re_match(Bin, Re) ->
    case re:run(Bin, Re) of {match, _} -> true; nomatch -> false end.

brevity_re_starts_with(Bin, Re) ->
    case re:run(Bin, Re, [{offset, 0}]) of
        {match, [{0, _}|_]} -> true;
        _ -> false
    end.

brevity_re_ends_with(Bin, Re) ->
    case re:run(Bin, Re) of
        {match, [{Pos, Len}|_]} -> Pos + Len =:= byte_size(Bin);
        nomatch -> false
    end.

brevity_re_blob_index_of(Bin, Re) ->
    case re:run(Bin, Re) of
        {match, [{Pos, _}|_]} -> Pos;
        nomatch -> -1
    end.

brevity_re_index_of(Bin, Re) ->
    case re:run(Bin, Re) of
        {match, [{Pos, _}|_]} -> length(unicode:characters_to_list(binary:part(Bin, 0, Pos)));
        nomatch -> -1
    end.

brevity_re_before(Bin, Re) ->
    case re:run(Bin, Re) of
        {match, [{Pos, _}|_]} -> binary:part(Bin, 0, Pos);
        nomatch -> Bin
    end.

brevity_re_after(Bin, Re) ->
    case re:run(Bin, Re) of
        {match, [{Pos, Len}|_]} -> binary:part(Bin, Pos + Len, byte_size(Bin) - Pos - Len);
        nomatch -> <<>>
    end.

%% ── Wire-format helpers ─────────────────────────────────────────────────────
%% Given a to-field binary, the wire name its last token names on us (val,
%% ~val, #x, @N). The to is bare and relative to us (:x, x, alias:x). Returns
%% the name or nomatch.
extract_to_selector_(Bin) when is_binary(Bin) ->
    case catch bv_addr_split_(Bin) of
        Toks when is_list(Toks), Toks =/= [] ->
            case lists:last(Toks) of
                self -> nomatch;
                Last when is_binary(Last) -> Last
            end;
        _ -> nomatch
    end;
extract_to_selector_(_) -> nomatch.

brevity_text_at(Bin, Idx) ->
    L = unicode:characters_to_list(Bin),
    unicode:characters_to_binary([lists:nth(Idx + 1, L)]).

brevity_grapheme_at(Bin, Idx) ->
    Gs = brevity_grapheme_list(Bin),
    unicode:characters_to_binary([lists:nth(Idx + 1, Gs)]).

brevity_blob_to_hex(Bin) ->
    << <<(brevity_hex_byte(B))/binary>> || <<B>> <= Bin >>.
brevity_hex_byte(B) when B < 16 ->
    <<"0", (integer_to_binary(B, 16))/binary>>;
brevity_hex_byte(B) ->
    list_to_binary(string:lowercase(binary_to_list(integer_to_binary(B, 16)))).
brevity_blob_from_hex(Hex) ->
    brevity_blob_from_hex(Hex, <<>>).
brevity_blob_from_hex(<<>>, Acc) -> Acc;
brevity_blob_from_hex(<<H:2/binary, Rest/binary>>, Acc) ->
    B = binary_to_integer(H, 16),
    brevity_blob_from_hex(Rest, <<Acc/binary, B>>).

%% List method helpers. Equality (brevity_eq) handles cross-type Integer/Float
%% and value-equal Decimals; for everything else falls back to =:=.
brevity_eq({bv_dyn, A, _}, B) -> brevity_eq(A, B);
brevity_eq(A, {bv_dyn, B, _}) -> brevity_eq(A, B);
brevity_eq(A, B) when is_integer(A), is_integer(B) -> A =:= B;
brevity_eq(A, B) when is_integer(A), is_float(B) -> float(A) == B;
brevity_eq(A, B) when is_float(A), is_integer(B) -> A == float(B);
%% A Map: equal values under the same keys.
brevity_eq({bv_map, A}, {bv_map, B}) ->
    map_size(A) =:= map_size(B) andalso lists:all(fun({K, X}) -> maps:is_key(K, B) andalso brevity_eq(X, maps:get(K, B)) end, maps:to_list(A));
brevity_eq(A, B) -> A =:= B.

%% A Map (notes/map-and-collection-literals-2026-12-26.md): {bv_map, M}, M an Erlang map keyed by
%% the key's value, an Integer or a Text's binary. Erlang's term order sorts an integer before a
%% binary and binaries by their bytes, so Texts by their code points: a Map's entries are sorted
%% by that. A function that gives a Map gives a new one.
brevity_map_new(Pairs) -> {bv_map, maps:from_list(Pairs)}.
brevity_map_entries({bv_map, M}) -> lists:keysort(1, maps:to_list(M)).
brevity_map_size({bv_map, M}) -> map_size(M).
brevity_map_empty({bv_map, M}) -> map_size(M) =:= 0.
brevity_map_has({bv_map, M}, K) -> maps:is_key(K, M).
brevity_map_keys(Map) -> [K || {K, _} <- brevity_map_entries(Map)].
brevity_map_values(Map) -> [X || {_, X} <- brevity_map_entries(Map)].
brevity_map_get({bv_map, M}, K) -> maps:get(K, M, null).
brevity_map_put({bv_map, M}, K, X) -> {bv_map, M#{K => X}}.
brevity_map_remove({bv_map, M}, K) -> {bv_map, maps:remove(K, M)}.

brevity_list_first([]) -> null;
brevity_list_first([H|_]) -> H.
brevity_list_last([]) -> null;
brevity_list_last([X]) -> X;
brevity_list_last([_|T]) -> brevity_list_last(T).

brevity_list_at(L, N) when N < 0 -> null;
brevity_list_at(L, N) ->
    case length(L) > N of
        true -> lists:nth(N + 1, L);
        false -> null
    end.

%% From A up to B, not B, by Step: down when Step is negative. A step of 0 is an error.
brevity_list_range(_, _, 0) -> error(range_step_zero);
brevity_list_range(A, B, S) when S > 0, A >= B -> [];
brevity_list_range(A, B, S) when S < 0, A =< B -> [];
brevity_list_range(A, B, S) when S > 0 -> lists:seq(A, B - 1, S);
brevity_list_range(A, B, S) -> lists:seq(A, B + 1, S).
brevity_list_take(_, N) when N =< 0 -> [];
brevity_list_take(L, N) ->
    Sz = length(L),
    Take = if N > Sz -> Sz; true -> N end,
    lists:sublist(L, Take).

brevity_list_from(L, N) when N =< 0 -> L;
brevity_list_from(L, N) ->
    Sz = length(L),
    Skip = if N > Sz -> Sz; true -> N end,
    lists:nthtail(Skip, L).

brevity_list_slice(L, Start) -> brevity_list_from(L, Start).
brevity_list_slice(L, Start, End) ->
    brevity_list_take(brevity_list_from(L, Start), End - Start).

brevity_list_index_of(L, V) -> brevity_list_index_of(L, V, 0).
brevity_list_index_of([], _, _) -> -1;
brevity_list_index_of([H|T], V, I) ->
    case brevity_eq(H, V) of
        true -> I;
        false -> brevity_list_index_of(T, V, I + 1)
    end.

brevity_list_contains([], _) -> false;
brevity_list_contains([H|T], V) ->
    case brevity_eq(H, V) of
        true -> true;
        false -> brevity_list_contains(T, V)
    end.

brevity_list_starts_with(_, []) -> true;
brevity_list_starts_with([], _) -> false;
brevity_list_starts_with([H1|T1], [H2|T2]) ->
    case brevity_eq(H1, H2) of
        true -> brevity_list_starts_with(T1, T2);
        false -> false
    end.

brevity_list_ends_with(L, S) ->
    Ls = length(L),
    Ss = length(S),
    case Ss > Ls of
        true -> false;
        false -> brevity_list_starts_with(lists:nthtail(Ls - Ss, L), S)
    end.

brevity_list_before(L, V) -> brevity_list_before(L, V, []).
brevity_list_before([], _, Acc) -> lists:reverse(Acc);
brevity_list_before([H|T], V, Acc) ->
    case brevity_eq(H, V) of
        true -> lists:reverse(Acc);
        false -> brevity_list_before(T, V, [H|Acc])
    end.

brevity_list_after([], _) -> [];
brevity_list_after([H|T], V) ->
    case brevity_eq(H, V) of
        true -> T;
        false -> brevity_list_after(T, V)
    end.

brevity_list_replace(L, Needle, Repl, All) ->
    brevity_list_replace(L, Needle, Repl, All, false, []).
brevity_list_replace([], _, _, _, _, Acc) -> lists:reverse(Acc);
brevity_list_replace([H|T], N, R, All, Replaced, Acc) ->
    Match = (not Replaced orelse All) andalso brevity_eq(H, N),
    case Match of
        true -> brevity_list_replace(T, N, R, All, true, [R|Acc]);
        false -> brevity_list_replace(T, N, R, All, Replaced, [H|Acc])
    end.

brevity_list_unique(L) -> brevity_list_unique(L, []).
brevity_list_unique([], Acc) -> lists:reverse(Acc);
brevity_list_unique([H|T], Acc) ->
    case lists:any(fun(X) -> brevity_eq(X, H) end, Acc) of
        true -> brevity_list_unique(T, Acc);
        false -> brevity_list_unique(T, [H|Acc])
    end.


%% ── Calls back into the actor's own module ─────────────────────────────────
%% What follows calls the actor's module: its dispatch, read table, run-as and
%% type registry. A generated module exports those callbacks, and each process
%% records its module at its entry point (start, main, start_internal…), as a
%% behaviour's runtime holds its callback module.

bv_mod_() -> get(bv_mod).


%% A type's wire tag is its address: its authority, the classes that own it,
%% and its bare name (:Point, :W:X, ./svc:Point). bv_type_name/1, emitted
%% with the program's registry, gives the key of the type a tag names, under
%% its key or the alias spelling of its authority (Svc:Point), or undefined.

%% A typed value of a type of one positional field in its bracketed form: nothing, or with its
%% named part. Of a List field (\`ListField\`), [] is that field's value, an empty List.
bv_type_tuple_([], ListField, _) -> not ListField;
bv_type_tuple_(P, _, NFields) when is_list(P), NFields > 1, length(P) =< 2 -> is_map(lists:last(P));
bv_type_tuple_(_, _, _) -> false.
%% Whether a type's first field is a List.
bv_list_field_(K) ->
    case (bv_mod_()):bv_type_tys(K) of
        [[<<"%t">>, <<"List">>, _] | _] -> true;
        [[<<"%opt">>, [<<"%t">>, <<"List">>, _]] | _] -> true;
        _ -> false
    end.
%% A typed value handed on in this process is one already.
bv_from_wire(_Tag, #{<<"__type">> := _} = V, _Fields) -> V;
bv_from_wire(Tag, Payload0, Fields) when is_binary(Tag) ->
    case (bv_mod_()):bv_type_name(Tag) of
        undefined -> Payload0;
        Name ->
            Pos = bv_pos_(Fields),
            %% A type of one positional field comes as that field's value, unless it is a tuple:
            %% [] (unless the field is a List), [V, #{K}], or [#{K}] with the positional absent.
            %% Named values alone, its positionals absent, come as their map.
            Payload = case is_map(Payload0) andalso Pos < length(Fields) of
                true -> [Payload0];
                false -> case Pos =:= 1 andalso not bv_type_tuple_(Payload0, bv_list_field_(Name), length(Fields)) of true -> [Payload0]; false -> Payload0 end
            end,
            bv_from_wire_(Name, Pos, Payload, Fields)
    end;
bv_from_wire(_Tag, Payload, _Fields) -> Payload.
bv_from_wire_(_Name, _Pos, Payload, _Fields) when not is_list(Payload) -> Payload;
bv_from_wire_(Name, Pos, Payload, Fields) ->
    {PosFs, NamedFs} = lists:split(Pos, Fields),
    {PosVals, Named} = bv_wire_split_(Payload, Pos, length(Fields)),
    N = min(Pos, length(PosVals)),
    %% Each field comes in by its declared type, as the value it holds: a term's, a List's.
    Tys = case (bv_mod_()):bv_type_tys(Name) of L_ when is_list(L_), length(L_) =:= length(Fields) -> maps:from_list(lists:zip(Fields, L_)); _ -> #{} end,
    In = fun(F, V) -> case maps:find(F, Tys) of {ok, T} -> (bv_mod_()):bv_unwire_reply(V, T); error -> V end end,
    Base = lists:foldl(fun
        ({_F, null}, Acc) -> Acc;
        ({F, V}, Acc) -> Acc#{F => In(F, V)}
    end, #{<<"__type">> => Name}, lists:zip(lists:sublist(PosFs, N), lists:sublist(PosVals, N))),
    Got = lists:foldl(fun(F, Acc) ->
        case maps:get(F, Named, undefined) of
            undefined -> Acc;
            V -> Acc#{F => In(F, V)}
        end
    end, Base, NamedFs),
    %% A field the sender omitted takes its default.
    maps:merge((bv_mod_()):bv_type_dflt(Name), Got).
bv_inst_call_(Pid, Op, Payload) when is_pid(Pid) ->
    Id_ = integer_to_binary(bv_next_seq_()),
    Pid ! {bv_dispatch, self(), Op, Payload, Id_, bv_call_scope_()},
    R_ = bv_await_(Id_),
    bv_drain_notify_(),
    R_;
bv_inst_call_(_, _, _) -> null.
%% A call on an instance we hold. One made answering a subscription is a $sub to it, kept
%% and ended as bv_sub_read_'s are: each later value it publishes evaluates the
%% subscription again. Any other call is a call.
bv_child_call_(Pid, Op, Payload) ->
    Id_ = integer_to_binary(bv_next_seq_()),
    case bv_child_sub_(Pid, Op, Payload, Id_) of
        {kept, V_} -> V_;
        plain ->
            Pid ! {bv_dispatch, self(), Op, Payload, Id_, bv_call_scope_()},
            R_ = bv_await_(Id_),
            bv_drain_notify_(),
            R_;
        Msg_ ->
            Pid ! {bv_dispatch_msg, self(), {<<"$sub">>, Op}, Msg_, Payload, Id_},
            R_ = bv_await_(Id_),
            bv_dep_got_(Id_, R_),
            bv_drain_notify_(),
            R_
    end.
bv_child_sub_(Pid, Op, Payload, Id) when is_pid(Pid), is_binary(Op) ->
    Plain_ = case binary:last(Op) of $! -> true; $. -> true; _ -> binary:first(Op) =:= $$ end,
    case {get(bv_ans_), Plain_} of
        {undefined, _} -> plain;
        {_, true} -> plain;
        {Sub_, false} ->
            case bv_sub_live_(Sub_) of
                false -> plain;
                true ->
                    Args_ = case Payload of
                        M_ when is_map(M_), map_size(M_) =:= 0 -> null;
                        {_, [], _} -> null;
                        {bv_arg, AP_, _} -> AP_;
                        {bv_varg, AP_, _} -> AP_;
                        _ -> Payload
                    end,
                    Key_ = {{child, Pid, Op}, Args_},
                    put({bv_seen_, Sub_}, [Key_ | bv_dict_list_({bv_seen_, Sub_})]),
                    case lists:keyfind(Key_, 1, bv_dict_list_({bv_deps_, Sub_})) of
                        {_, _, _, _, {value, V_}} -> {kept, V_};
                        {_, _, _, _, _} -> plain;
                        false ->
                            put({bv_deps_, Sub_}, bv_dict_list_({bv_deps_, Sub_}) ++ [{Key_, Id, {child, Pid, Op}, undefined, none}]),
                            put({bv_dep_of_, Id}, Sub_),
                            put({pending_subscribe, Id}, fun(Re_) -> bv_dep_value_(Sub_, Id, Re_), bv_republish_(Sub_, undefined) end),
                            #{<<"id">> => Id, <<"op">> => case Args_ of null -> <<"$sub">>; _ -> [Args_, <<"$sub">>] end}
                    end
            end
    end;
bv_child_sub_(_, _, _, _) -> plain.
%% A request's fr, as a function's (:fr) reads it (notes/receiving-from-2026-11-30.md):
%% as it arrived, or for a direct local call the calling scope, which the call sets
%% (bv_call_scope_) and self_send hands on (bv_req_from_).
bv_req_from_() -> case get(bv_req_from_) of undefined -> <<":">>; F_ -> F_ end.
bv_call_scope_() -> case get(bv_call_scope_) of undefined -> <<":">>; S_ -> S_ end.
%% A direct local call: the callee's from is the caller's scope, which is the caller's
%% again once it returns.
bv_call_as_(Fun) ->
    S_ = bv_call_scope_(),
    put(bv_req_from_, S_),
    try Fun() after put(bv_call_scope_, S_) end.
%% The scope of an actor's own code: the actor, under its address in an instance.
bv_scope_here_() -> case get(bv_scope_at_) of undefined -> <<":">>; A_ -> A_ end.
%% The reply to a call on an instance. A call that receives a failure fails in turn.
bv_await_(Id) ->
    receive {bv_reply, Id, Re_} -> Re_; {bv_error, Id, _} -> error(bv_call_failed);
        ${serveClasses('bv_await_(Id)')};
        ${asideLine('bv_await_(Id)')} end.
%% The same for a class whose constructor closes over its members: built in their
%% actor, it is any class's; built in its home (or a class inside it), the members'
%% actor, from the home's cell Token, comes first.
%% The same with several blocks first, innermost first: a class block extending its
%% parent's is declared in it (src/singleton_classes.js). Blocks is [{Class, Token}], each
%% read from the home's cell.
bv_outer_ctx_with_blocks_(Enclosing, Home, Blocks) ->
    case bv_my_class_() of
        Enclosing -> bv_outer_ctx_(Enclosing);
        _ ->
            {Outer_, Ref_, Chain_} = bv_outer_ctx_(Home),
            [{HomeClass_, HomePid_} | _] = Chain_,
            Read_ = fun(Token) ->
                case HomePid_ =:= self() of
                    true -> (bv_mod_()):bv_read_(HomeClass_, Token);
                    false ->
                        MRef_ = make_ref(),
                        HomePid_ ! {bv_outer_get, self(), Token, MRef_},
                        receive {bv_reply, MRef_, V_} -> V_ end
                end
            end,
            {Outer_, Ref_, [{C_, Read_(T_)} || {C_, T_} <- Blocks] ++ Chain_}
    end.
bv_outer_ctx_with_members_(Enclosing, Home, Token) ->
    case bv_my_class_() of
        Enclosing -> bv_outer_ctx_(Enclosing);
        _ ->
            {Outer_, Ref_, Chain_} = bv_outer_ctx_(Home),
            [{HomeClass_, HomePid_} | _] = Chain_,
            Members_ = case HomePid_ =:= self() of
                true -> (bv_mod_()):bv_read_(HomeClass_, Token);
                false ->
                    MRef_ = make_ref(),
                    HomePid_ ! {bv_outer_get, self(), Token, MRef_},
                    receive {bv_reply, MRef_, V_} -> V_ end
            end,
            {Outer_, Ref_, [{Enclosing, Members_} | Chain_]}
    end.
%% A class reading a cell of an actor it's declared in, Level actors up the chain:
%% \`$get\` to that actor's Token (\`~total\`), from a class declared in it. Each of
%% them answers in every wait, its idle one included, so a read is answered at the
%% owner's next wait or once its turn ends.
bv_outer_get_(Level, Token) ->
    Owner_ = case bv_chain_() of [] -> bv_outer_(); C_ -> element(2, lists:nth(Level, C_)) end,
    case Owner_ of
        Self_ when Self_ =:= self() -> (bv_mod_()):bv_read_(bv_my_class_(), Token);
        _ ->
            Ref_ = make_ref(),
            Owner_ ! {bv_outer_get, self(), Token, Ref_},
            receive {bv_reply, Ref_, V_} -> V_ end
    end.
%% A class subscribing to a cell of an actor it's declared in, Level actors up the
%% chain: that actor keeps this process as a subscriber (its writes tell it with
%% {bv_notify, Id, [V]}), and answers with the value now.
bv_outer_subscribe_(Level, Token, Id) ->
    Owner_ = case bv_chain_() of [] -> bv_outer_(); C_ -> element(2, lists:nth(Level, C_)) end,
    Ref_ = make_ref(),
    Owner_ ! {bv_outer_sub, self(), Token, Id, Ref_},
    receive {bv_reply, Ref_, V_} -> V_ end.
bv_answer_outer_sub_(From, Token, Id, Ref) ->
    Subs_ = case get({cell_subs, Token}) of undefined -> []; L_ -> L_ end,
    put({cell_subs, Token}, Subs_ ++ [{Id, From, null, null}]),
    From ! {bv_reply, Ref, (bv_mod_()):bv_read_(bv_my_class_(), Token)}.
%% That subscription ended (bv_forward_unsub_): it is dropped.
bv_answer_outer_unsub_(From, Token, Id) ->
    Subs_ = case get({cell_subs, Token}) of undefined -> []; L_ -> L_ end,
    put({cell_subs, Token}, [S_ || {I_, F_, _, _} = S_ <- Subs_, not (I_ =:= Id andalso F_ =:= From)]).
%% A write or a call from a class to an actor it's declared in, Level actors up the
%% chain (src/outer_reads.js): Op (\`{<<"$set">>, <<"~total">>}\`, \`<<"~helper">>\`) sent to
%% it as from inside it. It's served wherever a read is, so a class reads its own
%% writes. The result is a Tuple, as a self_send's is; a silent call doesn't wait.
outer_self_send(Level, Op, Payload, Silent) ->
    {Class_, Owner_} = case bv_chain_() of [] -> {<<>>, bv_outer_()}; C_ -> lists:nth(Level, C_) end,
    Ref_ = make_ref(),
    case Owner_ of
        Self_ when Self_ =:= self() -> bv_answer_outer_op_(self(), Class_, Op, Payload, Ref_);
        _ -> Owner_ ! {bv_outer_op, self(), Class_, Op, Payload, Ref_}
    end,
    case Silent of
        true -> bv_object_pack([]);
        %% A call back into us meanwhile (a lambda of ours the op calls) is answered (bv_up_await_).
        false -> bv_object_pack(bv_up_await_(Ref_))
    end.
bv_answer_outer_op_(From, _Class, {<<"$set">>, Token} = Op, Payload, Ref) when Token =/= null ->
    case bv_forwards_(Token) of
        true -> get(bv_base_) ! {bv_outer_op, From, (bv_mod_()):bv_block_base_class_(bv_my_class_()), Op, Payload, Ref};
        false -> bv_answer_own_op_(From, _Class, Op, Payload, Ref)
    end;
%% One by its root path (bv_rooted_send_): ours, its arm answers; the file's actor passes it to the
%% actor its path names.
bv_answer_outer_op_(From, _Class, {bv_fn_rooted, F}, Payload, Ref) ->
    case bv_fn_op_(bv_my_class_(), F) of
        {op, Op_} -> bv_answer_own_op_(From, bv_my_class_(), Op_, Payload, Ref);
        rooted ->
            case bv_outer_() =:= self() of
                true ->
                    case bv_rooted_at_(F) of
                        P_ when is_pid(P_), P_ =/= self() -> P_ ! {bv_outer_op, From, <<>>, {bv_fn_rooted, F}, Payload, Ref};
                        _ -> From ! {bv_error, Ref, <<"unhandled">>}
                    end;
                %% Not ours, in an inner actor: to the actor under us it names, or passed on up,
                %% answering calls to us while it waits.
                false ->
                    case bv_rooted_at_(F) of
                        Q_ when is_pid(Q_), Q_ =/= self() -> Q_ ! {bv_outer_op, From, <<>>, {bv_fn_rooted, F}, Payload, Ref};
                        _ ->
                            case bv_guard_(fun() -> {bv_up, bv_rooted_send_(F, Payload)} end) of
                                {bv_up, V_} -> From ! {bv_reply, Ref, V_};
                                {bv_failed, Fail_} -> From ! {bv_error, Ref, Fail_};
                                _ -> From ! {bv_error, Ref, <<"error">>}
                            end
                    end
            end
    end;
bv_answer_outer_op_(From, Class, Op, Payload, Ref) -> bv_answer_own_op_(From, Class, Op, Payload, Ref).
%% A function value's op here (\`#<:~h>\`, \`#<:g:@0>\`), or \`rooted\`: another actor's in the file, by its
%% root path. An instance's own are under its root path (\`#<:~Box:1:g:@0>\`), and any other is
%% another actor's, the file's included (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
bv_fn_op_(Class, <<"#<:", Sel/binary>>) ->
    S_ = binary:part(Sel, 0, byte_size(Sel) - 1),
    %% Ours by our root path; one still a path (\`~Inner:~g\`) is an actor's under us.
    Arm_ = fun(At) -> case (bv_mod_()):bv_lambda_arm_(Class, <<":", At/binary>>) of
        nomatch -> case binary:match(At, <<":">>) of nomatch -> {op, At}; _ -> rooted end;
        A_ -> {op, A_}
    end end,
    case get(bv_scope_at_) of
        <<":", At_/binary>> when byte_size(At_) > 0 ->
            N_ = byte_size(At_),
            case S_ of <<At_:N_/binary, ":", R_/binary>> -> Arm_(R_); _ -> rooted end;
        _ ->
            case (bv_mod_()):bv_lambda_arm_(Class, <<":", S_/binary>>) of
                nomatch -> case binary:match(S_, <<":">>) of nomatch -> {op, S_}; _ -> rooted end;
                A_ -> {op, A_}
            end
    end.
%% The actor a function value's root path names, as the file's actor holds it: the longest of its
%% paths that names one (\`~A\` of \`~A:give:@0\`), or none.
bv_rooted_at_(<<"#<:", Sel/binary>>) ->
    Toks_ = binary:split(binary:part(Sel, 0, byte_size(Sel) - 1), <<":">>, [global]),
    Found_ = [P_ || N_ <- lists:seq(length(Toks_) - 1, 1, -1),
              P_ <- [(bv_mod_()):bv_rooted_pid_(iolist_to_binary(lists:join(<<":">>, lists:sublist(Toks_, N_))))],
              is_pid(P_)],
    case Found_ of [P1_ | _] -> P1_; [] -> none end.
%% A call through a function value of another actor in the file (\`#<:~A:~h>\`, \`#<:~Box:1:~f>\`,
%% the file's \`#<:r:@0>\`): up through the actors holding us to one it's the own of, or to the
%% file's actor, which passes it to the actor its path names.
%% Its reply's values, as self_send_re's.
bv_rooted_send_(F, Payload) ->
    Ref_ = make_ref(),
    Msg_ = {bv_outer_op, self(), <<>>, {bv_fn_rooted, F}, Payload, Ref_},
    case bv_outer_() =:= self() of
        true ->
            case bv_rooted_at_(F) of
                P_ when is_pid(P_) -> P_ ! Msg_;
                _ -> error(bv_call_failed)
            end;
        %% From an instance: to the actor holding it, which runs it if it's its own, else passes it
        %% on up; the file's actor, to one with no holder.
        false -> (case get(bv_holder_) of {_, H_} when is_pid(H_) -> H_; _ -> bv_outer_() end) ! Msg_
    end,
    bv_up_await_(Ref_).
%% While it waits, a call made to this instance (the function it called calling back into it) is
%% answered, as the actor holding it answers its calls while waiting on it: one of our functions by
%% its root path (bv_rooted_send_), or by its op, as an actor we hold calls it (outer_self_send) from
%% the function we called back in it.
bv_up_await_(Ref) ->
    receive
        {bv_reply, Ref, V_} -> V_;
        {bv_error, Ref, _} -> error(bv_call_failed);
        {bv_dispatch, From_, Op_, Payload_, Id_, Scope_} -> bv_up_dispatch_(From_, Op_, Payload_, Id_, Scope_), bv_up_await_(Ref);
        {bv_dispatch, From_, Op_, Payload_, Id_} -> bv_up_dispatch_(From_, Op_, Payload_, Id_, get(bv_req_from_)), bv_up_await_(Ref);
        {bv_outer_op, From_, Class_, Op_, Payload_, ORef_} -> bv_answer_outer_op_(From_, Class_, Op_, Payload_, ORef_), bv_up_await_(Ref)
    end.
bv_up_dispatch_(From, Op, Payload, Id, Scope) ->
    Saved_ = {get(bv_caller_), get(bv_req_from_)},
    put(bv_req_from_, Scope),
    (get(bv_run_dispatch_))(From, Op, Payload, Id),
    {C_, R_} = Saved_, put(bv_caller_, C_), put(bv_req_from_, R_).
%% A function value of another actor (\`#<x:~g>\`, notes/functions-as-values-2026-11-27.md): its
%% call goes to that actor, its last token the op. Its reply, as await_response_ gives it.
bv_far_send_(<<"#<", R/binary>>, Payload) ->
    At_ = binary:part(R, 0, byte_size(R) - 1),
    Op_ = lists:last(binary:split(At_, <<":">>, [global])),
    {Arg_, ArgTy_} = case Payload of
        {bv_arg, AP_, AT_} -> {AP_, AT_};
        {bv_varg, AP_, AT_} -> {AP_, AT_};
        L0_ when is_list(L0_), L0_ =/= [] -> {L0_, undefined};
        _ -> {none, undefined}
    end,
    Id_ = integer_to_binary(bv_next_seq_()),
    Base_ = #{<<"id">> => Id_, <<"to">> => At_, <<"op">> => case Arg_ of none -> Op_; _ -> [Arg_, Op_] end},
    Msg_ = case ArgTy_ of undefined -> Base_; _ -> Base_#{<<"ty">> => ArgTy_} end,
    bv_put_request_(bv_wire_out_(bv_op_msg_(Msg_))),
    await_response_(Id_).
bv_answer_own_op_(From, Class, Op, Payload, Ref) ->
    case bv_guard_(fun() -> (bv_mod_()):bv_run_as_(Class, Op, Payload) end) of
        {ok, Re_, Ty_} -> From ! {bv_reply, Ref, bv_re_((bv_mod_()):bv_unwire_reply(Re_, Ty_), Ty_)};
        {bv_failed, Fail_} -> From ! {bv_error, Ref, Fail_};
        _ -> From ! {bv_error, Ref, <<"error">>}
    end.
%% \`$get\` from a class declared in us, answered from the table \`$get\` reads
%% (bv_read_). A cell that a class's construction waits on isn't declared yet: the
%% read is held until its line runs (src/init_order.js).
bv_answer_outer_(From, Token, Ref) ->
    case bv_forwards_(Token) of
        true -> get(bv_base_) ! {bv_outer_get, From, Token, Ref};
        false -> bv_answer_own_(From, Token, Ref)
    end.
bv_answer_own_(From, Token, Ref) ->
    case get({bv_pending_, Token}) of
        undefined -> From ! {bv_reply, Ref, (bv_mod_()):bv_read_(bv_my_class_(), Token)};
        Waiting_ -> put({bv_pending_, Token}, [{From, Ref} | Waiting_])
    end.
%% ── Class blocks (notes/wire-extend-and-as-2026-11-20.md) ─────────────────
%% A class block that extends another holds it as its base (bv_base_), reads and
%% writes the cells it inherits there, and forwards them there for its family and
%% its extenders. \`$extend\` records an extender (bv_extenders_), which may then
%% reach the block's protected cells. bv_block_info_ is {Names, Table, Self, Forwards}.
bv_forwards_(Token) ->
    {_, _, _, Fwd_, _, _, _} = (bv_mod_()):bv_block_info_(bv_my_class_()),
    %% Our base here, or in another file.
    (get(bv_base_) =/= undefined orelse bv_remote_(undefined) =/= <<>>) andalso lists:member(Token, Fwd_).
bv_is_extender_(From) when is_binary(From) ->
    case get(bv_layer_ctx_) of {From, _, _, _} -> true; _ -> bv_is_recorded_(From) end;
bv_is_extender_(_) -> false.
bv_is_recorded_(From) ->
    Recs_ = case get(bv_extenders_) of undefined -> []; L_ -> L_ end,
    lists:any(fun({K_, _, _, _}) -> From =:= K_ orelse (byte_size(From) > byte_size(K_) andalso binary:part(From, 0, byte_size(K_) + 1) =:= <<K_/binary, ":">>) end, Recs_).
%% From (as As) extends us with Table, recorded if every name in it is ours. A
%% block with a base registers it there too, with the names either of us overrides
%% in the base's terms.
bv_extend_here_(From, As, Table, Pid) ->
    {Names_, Own_, Self_, _, _, _, _} = (bv_mod_()):bv_block_info_(bv_my_class_()),
    case is_list(Table) andalso lists:all(fun(N_) -> lists:member(N_, Names_) end, Table) of
        false -> {error, <<"unknown_name">>};
        true ->
            Up_ = case get(bv_base_) of
                undefined when Self_ =/= <<>> ->
                    case (bv_mod_()):bv_block_remote_(bv_my_class_()) of
                        {RA_, RNames_} when RA_ =/= <<>> ->
                            bv_wire_call_(RA_, <<"$extend">>, [#{<<"block">> => Own_ ++ [N_ || N_ <- Table, lists:member(N_, RNames_), not lists:member(N_, Own_)]}], As, true),
                            ok;
                        _ -> ok
                    end;
                undefined -> ok;
                Base_ ->
                    {BaseNames_, _, _, _, _, _, _} = (bv_mod_()):bv_block_info_((bv_mod_()):bv_block_base_class_(bv_my_class_())),
                    bv_extend_at_(Base_, Self_, As, Own_ ++ [N_ || N_ <- Table, lists:member(N_, BaseNames_), not lists:member(N_, Own_)])
            end,
            case Up_ of
                %% One record per context: a \`$extend\` again replaces it.
                ok -> put(bv_extenders_, [R_ || {F_, A_, _, _} = R_ <- (case get(bv_extenders_) of undefined -> []; L_ -> L_ end), not (F_ =:= From andalso A_ =:= As)] ++ [{From, As, Table, Pid}]), ok;
                E_ -> E_
            end
    end.
%% ── A class block whose base is in another file (bv_block_remote_ is its
%% address and what it declares, by its doc): every message to it is a wire
%% message, written by the block itself, as from its own address, and waited for
%% in a loop that keeps answering the wire and the blocks around it.
bv_remote_() -> bv_remote_(undefined).
%% Our base in another actor: a block's parent block, or an instance's layer (for the
%% parent Owner names, else its first). <<>>: none, or here.
bv_remote_(Owner) ->
    case (bv_mod_()):bv_block_remote_(bv_my_class_()) of
        {A_, _} when A_ =/= <<>> -> A_;
        _ ->
            Layers_ = case get(bv_layers_) of undefined -> #{}; L_ -> L_ end,
            case maps:get(Owner, Layers_, undefined) of
                undefined -> case maps:values(Layers_) of [V_ | _] -> V_; [] -> <<>> end;
                V_ -> V_
            end
    end.
%% Our address: a block's is known; an instance's, as it was published.
bv_self_() ->
    case get(bv_self_at_) of
        undefined -> {_, _, S_, _, _, _, _} = (bv_mod_()):bv_block_info_(bv_my_class_()), S_;
        S_ -> S_
    end.
%% Whether From is our base: a callback from it.
bv_is_base_(From) ->
    {_, _, _, _, BaseSelf_, _, _} = (bv_mod_()):bv_block_info_(bv_my_class_()),
    (BaseSelf_ =/= <<>> andalso From =:= BaseSelf_)
        orelse lists:member(From, maps:values(case get(bv_layers_) of undefined -> #{}; L_ -> L_ end)).
%% The context we run in: the call's, or a layer's, its whole life.
bv_cur_ctx_() -> case get(bv_ctx_) of undefined -> get(bv_layer_ctx_); C_ -> C_ end.
%% \`super(args)\` for a parent in another file: \`$new\` there, \`as\` us, makes our layer
%% and runs its constructor; we keep its address, for that parent.
bv_new_layer_(Parent, Address, Payload, Ty) ->
    Self_ = bv_self_(),
    At_ = bv_re_one_(bv_wire_call_(Address, <<"$new">>, Payload, Self_, true, Ty)),
    put(bv_layers_, maps:put(Parent, bv_to_addr_(At_), case get(bv_layers_) of undefined -> #{}; L_ -> L_ end)),
    ok.
bv_wire_call_(To, Op, Payload, As, Wait) -> bv_wire_call_(To, Op, Payload, As, Wait, undefined).
bv_wire_call_(To, Op, Payload, As, Wait, TyOver) ->
    Self_ = bv_self_(),
    {WOp_, To_} = case Op of {O_, T_} -> {O_, <<To/binary, ":", T_/binary>>}; _ -> {Op, To} end,
    %% Its arg tuple as a message holds it, a list; with the tag it came with.
    {Arg_, ArgTy_} = case Payload of
        {_, [], _} -> {none, undefined};
        {bv_arg, AP_, AT_} -> {AP_, AT_};
        {bv_varg, AP_, AT_} -> {AP_, AT_};
        M0_ when is_map(M0_), map_size(M0_) =:= 0 -> {none, undefined};
        L0_ when is_list(L0_), L0_ =/= [] -> {L0_, undefined};
        M0_ when is_map(M0_) -> {[M0_], undefined};
        _ -> {none, undefined}
    end,
    HasArgs_ = Arg_ =/= none,
    OpV_ = case HasArgs_ of false -> WOp_; true -> [Arg_, WOp_] end,
    Seq_ = bv_next_seq_(),
    Id_ = integer_to_binary(Seq_),
    Base_ = #{<<"id">> => Id_, <<"op">> => OpV_, <<"to">> => To_, <<"fr">> => Self_},
    %% A message with \`as\` is the delegation's, untyped; \`$extend\`'s record is tagged;
    %% one whose tags are given (\`$new\` for a layer) carries them.
    Ty_ = case {HasArgs_, TyOver} of
        {true, undefined} when ArgTy_ =/= undefined -> #{<<"ty">> => ArgTy_};
        %% \`$extend\`'s record: the names it overrides, its block's and its instances', Lists of Text.
        {true, undefined} when WOp_ =:= <<"$extend">>, is_list(Arg_) -> #{<<"ty">> => bv_reduce_ty_([case X_ of XM_ when is_map(XM_) -> maps:map(fun(_, _) -> [<<"%t">>, <<"List">>, [<<"Text">>]] end, XM_); _ -> <<"Anything">> end || X_ <- Arg_])};
        {true, undefined} when WOp_ =/= <<"$extend">>, As =:= undefined -> #{<<"ty">> => case Arg_ of L_ when is_list(L_) -> bv_reduce_ty_([<<"Anything">> || _ <- L_]); _ -> <<"Anything">> end};
        {true, undefined} -> #{};
        {true, _} -> #{<<"ty">> => TyOver};
        _ -> #{}
    end,
    Msg_ = bv_op_msg_(maps:merge(maps:merge(Base_, Ty_), case As of undefined -> #{}; _ -> #{<<"as">> => As} end)),
    case Wait of
        true -> bv_outer_() ! {bv_await_line, self(), Self_, Id_};
        false -> ok
    end,
    io:put_chars([json_line_(bv_reply_from_(Msg_)), $\n]),
    case Wait of true -> bv_block_await_(Id_); false -> null end.
bv_block_await_(Id) ->
    receive
        {bv_line, Id, eof} -> null;
        {bv_line, Id, M_} ->
            case bv_reply_kind_(M_) of
                {re, #{<<"re">> := bv_malformed}} -> error({bv_as, <<"error">>});
                {re, R_} -> bv_re_(bv_read_re_(maps:get(<<"re">>, R_), maps:get(<<"ty">>, R_, null)), maps:get(<<"ty">>, R_, null));
                {ex, R_} -> error({bv_as, case maps:get(<<"ex">>, R_) of E_ when is_map(E_) -> hd(maps:values(E_)); E_ -> E_ end})
            end;
        {bv_dispatch_wire, From_, Op_, Msg_, Payload_, WId_} -> (bv_mod_()):bv_wire_in_(bv_my_class_(), From_, Op_, Msg_, Payload_, WId_), bv_block_await_(Id);
        {bv_deleg, P_, Op_, Pl_, F_, A_, R_} -> bv_answer_deleg_(P_, Op_, Pl_, F_, A_, R_), bv_block_await_(Id);
        {bv_outer_get, OFrom_, OKey_, ORef_} -> bv_answer_outer_(OFrom_, OKey_, ORef_), bv_block_await_(Id);
        {bv_outer_op, PFrom_, PClass_, POp_, PPayload_, PRef_} -> bv_answer_outer_op_(PFrom_, PClass_, POp_, PPayload_, PRef_), bv_block_await_(Id)
    end.
bv_extend_remote_() ->
    {_, Table_, _, _, _, _, _} = (bv_mod_()):bv_block_info_(bv_my_class_()),
    Arg_ = case (bv_mod_()):bv_block_instance_(bv_my_class_()) of
        {[], _} -> #{<<"block">> => Table_};
        {Inst_, _} -> #{<<"block">> => Table_, <<"instance">> => Inst_}
    end,
    bv_wire_call_(bv_remote_(), <<"$extend">>, [Arg_], undefined, true),
    ok.
bv_extend_at_(Pid, From, As, Table) ->
    Ref_ = make_ref(),
    Pid ! {bv_extend, self(), From, As, Table, Ref_},
    receive {bv_reply, Ref_, ok} -> ok; {bv_error, Ref_, R_} -> {error, R_} end.
bv_answer_extend_(Pid, From, As, Table, Ref) ->
    case bv_extend_here_(From, As, Table, Pid) of
        ok -> Pid ! {bv_reply, Ref, ok};
        {error, R_} -> Pid ! {bv_error, Ref, R_}
    end.
%% Our block, as it's built: its base is the block in its home's cell HomeToken.
bv_extend_self_(HomeToken) ->
    HomePid_ = case bv_chain_() of [] -> bv_outer_(); [{_, P_} | _] -> P_ end,
    Ref_ = make_ref(),
    HomePid_ ! {bv_outer_get, self(), HomeToken, Ref_},
    Base_ = receive {bv_reply, Ref_, V_} -> V_ end,
    put(bv_base_, Base_),
    {_, Table_, Self_, _, _, _, _} = (bv_mod_()):bv_block_info_(bv_my_class_()),
    case bv_extend_at_(Base_, Self_, Self_, Table_) of ok -> ok; {error, R_} -> error({bv_as, R_}) end.
bv_base_get_(Token) -> bv_base_get_(Token, undefined).
bv_base_get_(Token, Owner) ->
    case bv_remote_(Owner) of
        <<>> -> bv_base_get_local_(Token);
        RA_ -> bv_re_one_(bv_wire_call_(RA_, {<<"$get">>, Token}, #{}, undefined, true))
    end.
bv_base_get_local_(Token) ->
    Ref_ = make_ref(),
    get(bv_base_) ! {bv_outer_get, self(), Token, Ref_},
    receive {bv_reply, Ref_, V_} -> V_ end.
bv_base_set_(Token, Payload) -> bv_base_set_(Token, Payload, undefined).
bv_base_set_(Token, Payload, Owner) -> bv_base_set_(Token, Payload, Owner, undefined).
%% Tag: the cell's type, which a layer in another file checks the write against.
bv_base_set_(Token, Payload, Owner, Tag) -> bv_base_set_(Token, Payload, Owner, Tag, <<"$set.">>).
%% WOp: one-way (\`$set.\`), or, relaying a write that asked for its reply, \`$set\`.
bv_base_set_(Token, Payload, Owner, Tag, WOp) ->
    case bv_remote_(Owner) of
        <<>> -> bv_base_set_local_(Token, Payload);
        RA_ -> bv_wire_call_(RA_, {WOp, Token}, Payload, undefined, false, Tag), ok
    end.
%% The base publishes the write before it answers, so a subscription we forward to it
%% (bv_forward_sub_) has its update here already: given on before our own answer.
bv_base_set_local_(Token, Payload) ->
    Ref_ = make_ref(),
    get(bv_base_) ! {bv_outer_op, self(), (bv_mod_()):bv_block_base_class_(bv_my_class_()), {<<"$set">>, Token}, Payload, Ref_},
    receive {bv_reply, Ref_, _} -> bv_drain_notify_(), ok; {bv_error, Ref_, _} -> error(bv_call_failed) end.
%% A message from the wire to a class block: \`$extend\`; a cell it inherits, from an
%% extender; a protected cell, from an extender (inside); anything else (pass).
bv_block_wire_(Op, Msg, Payload) ->
    WFrom_ = maps:get(<<"fr">>, Msg, null),
    case maps:is_key(<<"as">>, Msg) andalso bv_wire_op_(Op) =/= <<"$extend">> of
        %% Tagged as the function it ran replies.
        true ->
            OwnTy_ = case Op of {<<"$get">>, T_} -> (bv_mod_()):bv_cell_ty_(bv_my_class_(), T_); {_, _} -> null; _ -> (bv_mod_()):bv_fn_ty_(bv_my_class_(), Op) end,
            case bv_admit_call_(Op, bv_arg_out_(Msg, Payload), WFrom_, maps:get(<<"as">>, Msg)) of
                {bv_re, R_, RT_} -> {reply, R_, case OwnTy_ of null -> RT_; _ -> OwnTy_ end};
                R_ -> {reply, R_, OwnTy_}
            end;
        false -> bv_block_wire_op_(Op, Msg, Payload, WFrom_)
    end.
bv_block_wire_op_(Op, Msg, Payload, WFrom_) ->
    case Op of
        {<<"$extend">>, _} -> bv_block_extend_wire_(WFrom_, Msg, Payload);
        <<"$extend">> -> bv_block_extend_wire_(WFrom_, Msg, Payload);
        %% A cell we inherit is our base's one cell: from anyone for a public one.
        {<<"$get">>, T_} ->
            case bv_forwards_(T_) andalso (bv_is_extender_(WFrom_) orelse bv_public_token_(T_)) of true -> {reply, bv_base_get_(T_), bv_forward_tys_(T_)}; false -> bv_admit_(T_, WFrom_) end;
        {<<"$sub">>, T_} ->
            case bv_forwards_(T_) andalso (bv_is_extender_(WFrom_) orelse bv_public_token_(T_)) of true -> bv_forward_sub_(T_, maps:get(<<"id">>, Msg, null), WFrom_, maps:get(<<"to">>, Msg, null)); false -> pass end;
        {<<"$unsub">>, T_} ->
            case bv_forwards_(T_) andalso (bv_is_extender_(WFrom_) orelse bv_public_token_(T_)) of true -> bv_forward_unsub_(T_, maps:get(<<"id">>, Msg, null), WFrom_, Msg); false -> pass end;
        {<<"$set">>, T_} ->
            case bv_forwards_(T_) andalso (bv_is_extender_(WFrom_) orelse bv_public_token_(T_)) of true -> bv_base_set_(T_, bv_arg_out_(Msg, Payload), undefined, case (bv_mod_()):bv_forward_ty_(bv_my_class_(), T_) of null -> undefined; FTy_ -> FTy_ end, case maps:get(<<"_quiet">>, Msg, false) of true -> <<"$set.">>; _ -> <<"$set">> end), {reply, null}; false -> bv_admit_(T_, WFrom_) end;
        _ -> pass
    end.
%% A cell we inherit's type, for our answer for it.
bv_forward_tys_(T) -> (bv_mod_()):bv_forward_ty_(bv_my_class_(), T).
%% A subscription to a cell we inherit: we subscribe at our base, and tell the
%% subscriber each value under its id, from the address it subscribed to (Sub).
bv_forward_sub_(T, Id, To, Sub) ->
    Key_ = {bv_fwd_sub, make_ref()},
    put({bv_fwd_key, To, Id, T}, Key_),
    Ty_ = bv_forward_tys_(T),
    put({pending_subscribe, Key_}, fun(Re_) ->
        {FRe_, FTy_} = bv_tag_re_({bv_re_of_(Re_), Ty_}),
        Resp0_ = #{<<"id">> => Id, <<"re">> => FRe_, <<"to">> => To},
        Resp_ = case Sub of S_ when is_binary(S_) -> Resp0_#{<<"fr">> => S_}; _ -> Resp0_ end,
        io:put_chars([json_line_(bv_reply_from_(case FTy_ of null -> Resp_; _ -> Resp_#{<<"ty">> => FTy_} end)), $\n])
    end),
    Ref_ = make_ref(),
    get(bv_base_) ! {bv_outer_sub, self(), T, Key_, Ref_},
    receive {bv_reply, Ref_, V_} -> {reply, V_, Ty_} end.
%% Its \`$unsub\`: the subscription we hold at our base for it ends there.
bv_forward_unsub_(T, Id, To, Msg) ->
    case {get({bv_fwd_key, To, Id, T}), maps:get(<<"op">>, Msg, null), maps:is_key(<<"ty">>, Msg)} of
        {{bv_fwd_sub, _} = Key_, <<"$unsub">>, false} ->
            erase({bv_fwd_key, To, Id, T}),
            erase({pending_subscribe, Key_}),
            get(bv_base_) ! {bv_outer_unsub, self(), T, Key_},
            {reply, null};
        _ -> {fail, <<"unhandled">>}
    end.
bv_public_token_(<<"~", _/binary>>) -> false;
bv_public_token_(<<"#", _/binary>>) -> false;
bv_public_token_(_) -> true.
bv_admit_(<<"~", _/binary>>, From) -> case bv_is_extender_(From) of true -> inside; false -> pass end;
bv_admit_(_, _) -> pass.
%% ── Delegation (notes/wire-extend-and-as-2026-11-20.md, "as: a delegated call") ──
%% A delegated call runs the block's own definition in a context: an extender's
%% record {From, As, Table, Pid}, kept (bv_ctx_) for the call. A name in the
%% context's table resolves at the extender, by a callback to it (from us, with the
%% same As); anything else is the block's own, or its base's. A block waiting on
%% one of these keeps answering them, so the two sides can call each other back.
bv_ctx_has_(Name) -> case bv_cur_ctx_() of {_, _, T_, _} -> lists:member(Name, T_); _ -> false end.
bv_ctx_self_send(Op, Payload) -> bv_ctx_self_send(Op, Payload, false).
bv_ctx_direct_self_send(Op, Payload) -> bv_ctx_self_send(Op, Payload, true).
bv_ctx_self_send(Op, Payload, Direct) ->
    {_, _, _, _, _, Inh_, _} = (bv_mod_()):bv_block_info_(bv_my_class_()),
    Self_ = bv_self_(),
    Ctx_ = bv_cur_ctx_(),
    %% A call that fails fails the caller's call, as any self-call does (bv_call_self_).
    bv_object_pack(bv_call_self_(fun() ->
        case (not Direct) andalso bv_ctx_has_(Op) of
            true -> bv_callback_(Ctx_, Op, Payload);
            false ->
                case (not Direct) andalso not lists:member(Op, Inh_) of
                    true -> bv_run_own_(Op, Payload);
                    false ->
                        As_ = case Ctx_ of {_, A_, _, _} -> A_; _ -> Self_ end,
                        bv_to_base_(Op, Payload, Self_, As_)
                end
        end
    end)).
%% A call for a name we inherit, from anyone: our base runs it, for us.
bv_inherited_op_(Op, Payload) ->
    {_, _, _, _, _, Inh_, Own_} = (bv_mod_()):bv_block_info_(bv_my_class_()),
    Self_ = bv_self_(),
    case lists:member(Op, Inh_) andalso not lists:member(Op, Own_) of
        true ->
            As_ = case bv_cur_ctx_() of {_, A_, _, _} -> A_; _ -> Self_ end,
            case bv_to_base_(Op, Payload, Self_, As_) of
                {bv_re, R_, RT_} -> {ok, R_, case (bv_mod_()):bv_inherited_ty_(bv_my_class_(), Op) of null -> RT_; IT_ -> IT_ end};
                R_ -> {ok, R_, (bv_mod_()):bv_inherited_ty_(bv_my_class_(), Op)}
            end;
        false -> {error, bv_ex_key_(Op)}
    end.
bv_run_own_(Op, Payload) ->
    case (bv_mod_()):bv_run_as_(bv_my_class_(), Op, Payload) of
        {ok, Re_, Ty_} -> bv_re_((bv_mod_()):bv_unwire_reply(Re_, Ty_), Ty_);
        {error, _} -> error({bv_as, <<"unhandled">>})
    end.
%% A delegated call to our base, here or across the wire.
bv_to_base_(Op, Payload, Self, As) ->
    Owner_ = case is_binary(Op) of true -> (bv_mod_()):bv_inherited_owner_(bv_my_class_(), Op); false -> undefined end,
    case bv_remote_(Owner_) of
        <<>> -> bv_deliver_(get(bv_base_), Op, Payload, Self, As);
        RA_ -> bv_wire_call_(RA_, Op, Payload, As, true)
    end.
%% A callback to an extender in another actor goes across the wire, to its address.
bv_callback_(Ctx, Op, Payload) -> bv_callback_(Ctx, Op, Payload, undefined).
%% Ty: its args' tags, for a call that leaves this actor.
bv_callback_({From_, As_, _, undefined}, Op, Payload, Ty) ->
    bv_wire_call_(From_, Op, Payload, As_, case Op of {<<"$set.">>, _} -> false; _ -> true end, Ty);
bv_callback_({_, As_, _, Pid_}, {<<"$set.">>, Name}, Payload, _) when is_pid(Pid_) ->
    bv_deliver_(Pid_, {<<"$set">>, Name}, Payload, bv_self_(), As_);
bv_callback_({_, As_, _, Pid_}, Op, Payload, _) when is_pid(Pid_) ->
    bv_deliver_(Pid_, Op, Payload, bv_self_(), As_);
bv_callback_(_, _, _, _) -> error({bv_as, <<"a callback to an extender in another actor isn't supported yet">>}).
bv_ctx_get_(Name, Own) ->
    case bv_ctx_has_(Name) of
        true -> bv_re_one_(bv_callback_(bv_cur_ctx_(), {<<"$get">>, Name}, #{}));
        false -> Own()
    end.
bv_ctx_set_(Name, V, Inherited) -> bv_ctx_set_(Name, V, Inherited, undefined).
bv_ctx_set_(Name, V, Inherited, Owner) -> bv_ctx_set_(Name, V, Inherited, Owner, undefined).
%% Owner: the parent the cell is from, for a class with two layers.
bv_ctx_set_(Name, V, Inherited, Owner, Tag) ->
    case bv_ctx_has_(Name) of
        true -> bv_callback_(bv_cur_ctx_(), {<<"$set.">>, Name}, bv_arg_(V), case Tag of undefined -> <<"Anything">>; _ -> Tag end), ok;
        false when Inherited -> bv_base_set_(Name, bv_arg_(V), Owner, Tag);
        false -> bv_run_own_({<<"$set">>, Name}, bv_arg_(V)), ok
    end.
bv_deliver_(Pid, Op, Payload, From, As) ->
    Ref_ = make_ref(),
    Pid ! {bv_deleg, self(), Op, Payload, From, As, Ref_},
    bv_await_deleg_(Ref_).
bv_await_deleg_(Ref) ->
    receive {bv_reply, Ref, V_} -> V_; {bv_error, Ref, F_} -> error({bv_as, F_});
        {bv_deleg, P_, Op_, Pl_, F_, A_, R_} -> bv_answer_deleg_(P_, Op_, Pl_, F_, A_, R_), bv_await_deleg_(Ref);
        {bv_outer_get, OFrom_, OKey_, ORef_} -> bv_answer_outer_(OFrom_, OKey_, ORef_), bv_await_deleg_(Ref);
        {bv_outer_op, PFrom_, PClass_, POp_, PPayload_, PRef_} -> bv_answer_outer_op_(PFrom_, PClass_, POp_, PPayload_, PRef_), bv_await_deleg_(Ref)
    end.
bv_answer_deleg_(Pid, Op, Payload, From, As, Ref) ->
    case bv_guard_(fun() -> bv_admit_call_(Op, Payload, From, As) end) of
        {bv_failed, F_} -> Pid ! {bv_error, Ref, F_};
        Re_ -> Pid ! {bv_reply, Ref, Re_}
    end.
%% A delegated call (from an extender) or a callback (from our base): run in its
%% context, or passed on.
bv_admit_call_(Op, Payload, From, As) ->
    case get(bv_layer_ctx_) of
        %% From the instance that built us as its layer: run in its context, always.
        {LF_, LA_, _, _} = LC_ when LF_ =:= From, LA_ =:= As -> bv_run_ctx_(Op, Payload, LC_);
        _ -> bv_admit_call_ext_(Op, Payload, From, As)
    end.
bv_admit_call_ext_(Op, Payload, From, As) ->
    {_, _, _, _, _, _, Own_} = (bv_mod_()):bv_block_info_(bv_my_class_()),
    Self_ = bv_self_(),
    Name_ = case Op of {_, T_} -> T_; _ -> Op end,
    Recs_ = case get(bv_extenders_) of undefined -> []; L_ -> L_ end,
    case bv_is_base_(From) of
        true when As =:= Self_ -> bv_run_ctx_(Op, Payload, undefined);
        true ->
            case [R_ || {_, A_, _, _} = R_ <- Recs_, A_ =:= As] of
                [] -> error({bv_as, <<"unknown_context">>});
                [{_, _, Table_, _} = Rec_ | _] ->
                    case lists:member(Name_, Table_) of
                        true -> bv_callback_(Rec_, Op, Payload);
                        false -> bv_run_ctx_(Op, Payload, Rec_)
                    end
            end;
        false ->
            case [R_ || {F_, A_, _, _} = R_ <- Recs_, F_ =:= From, A_ =:= As] of
                [] -> error({bv_as, <<"unknown_context">>});
                [Rec_ | _] ->
                    case is_binary(Op) andalso not lists:member(Op, Own_) andalso (get(bv_base_) =/= undefined orelse bv_remote_(undefined) =/= <<>>) of
                        true -> bv_to_base_(Op, Payload, Self_, As);
                        false -> bv_run_ctx_(Op, Payload, Rec_)
                    end
            end
    end.
bv_run_ctx_(Op, Payload, Ctx) ->
    Prev_ = get(bv_ctx_),
    put(bv_ctx_, Ctx),
    try bv_run_own_(Op, Payload) after put(bv_ctx_, Prev_) end.
%% \`$extend\` to a class of ours from another file (its \`instance\` section names
%% only our instances' names), recorded; \`$new\` with \`as\` from an actor under a
%% recorded extender builds a layer, in that actor's context (bv_pending_layer_).
bv_class_extend_(Sel, Names, Message, Payload, From) ->
    Arg_ = case Payload of [A_ | _] -> A_; A_ -> A_ end,
    Inst_ = case is_map(Arg_) of true -> maps:get(<<"instance">>, Arg_, []); false -> [] end,
    case is_list(Inst_) andalso lists:all(fun(N_) -> lists:member(N_, Names) end, Inst_) of
        false -> error({bv_as, <<"unknown_name">>});
        true ->
            Recs_ = case get({bv_class_ext_, Sel}) of undefined -> []; R_ -> R_ end,
            put({bv_class_ext_, Sel}, Recs_ ++ [{From, maps:get(<<"as">>, Message, From), Inst_}]),
            {ok, [], null}
    end.
%% A class of ours (From is its label) extends one at Address in another file: its
%% \`$extend\` there, waited for; an \`ex\` fails our construction.
bv_class_handshake_(From, Address, Inst) ->
    Id_ = integer_to_binary(bv_next_seq_()),
    Msg0_ = #{<<"id">> => Id_, <<"op">> => [[#{<<"block">> => [], <<"instance">> => Inst}], <<"$extend">>], <<"to">> => Address, <<"fr">> => From,
        <<"ty">> => #{<<"block">> => [<<"%t">>, <<"List">>, [<<"Text">>]], <<"instance">> => [<<"%t">>, <<"List">>, [<<"Text">>]]}},
    Msg_ = bv_op_msg_(Msg0_),
    io:put_chars([json_line_(bv_reply_from_(Msg_)), $\n]),
    await_response_(Id_),
    ok.
%% A record from a class block of ours: one per context, a \`$extend\` again replacing it.
bv_class_ext_rec_(Sel, From, As, Inst) ->
    Recs_ = case get({bv_class_ext_, Sel}) of undefined -> []; R_ -> R_ end,
    put({bv_class_ext_, Sel}, [R_ || {F_, A_, _} = R_ <- Recs_, not (F_ =:= From andalso A_ =:= As)] ++ [{From, As, Inst}]).
bv_class_layer_(Sel, Message, From) ->
    Under_ = fun(K_) -> From =:= K_ orelse (byte_size(From) > byte_size(K_) andalso binary:part(From, 0, byte_size(K_) + 1) =:= <<K_/binary, ":">>) end,
    case [R_ || {K_, _, _} = R_ <- (case get({bv_class_ext_, Sel}) of undefined -> []; L_ -> L_ end), Under_(K_)] of
        [] -> error({bv_as, <<"unknown_context">>});
        [{_, _, Inst_} | _] -> put(bv_pending_layer_, {From, maps:get(<<"as">>, Message), Inst_, undefined}), ok
    end.
bv_wire_op_({Op_, _}) -> Op_;
bv_wire_op_(Op_) -> Op_.
bv_block_extend_wire_(From, Msg, Payload) ->
    Arg_ = case Payload of [A_ | _] -> A_; A_ -> A_ end,
    {_, InstNames_} = (bv_mod_()):bv_block_instance_(bv_my_class_()),
    %% Its \`instance\` section names our class's instances' names only.
    InstOk_ = case is_map(Arg_) andalso maps:get(<<"instance">>, Arg_, []) of
        I_ when is_list(I_) -> lists:all(fun(N_) -> lists:member(N_, InstNames_) end, I_);
        _ -> false
    end,
    Table_ = case is_map(Arg_) andalso InstOk_ of true -> maps:get(<<"block">>, Arg_, null); false -> null end,
    As_ = maps:get(<<"as">>, Msg, From),
    case bv_extend_here_(From, As_, Table_, undefined) of
        ok ->
            %% Its \`instance\` section goes to our file, which builds our class's layers:
            %% before our reply, so it has it by then.
            {_, _, Self_, _, _, _, _} = (bv_mod_()):bv_block_info_(bv_my_class_()),
            Sel_ = case Self_ of <<":", S_/binary>> -> S_; S_ -> S_ end,
            bv_outer_() ! {bv_class_ext_rec, Sel_, From, As_, maps:get(<<"instance">>, Arg_, [])},
            {reply, []};
        {error, R_} -> {fail, R_}
    end.
bv_cell_ready_(Token) ->
    Waiting_ = case erase({bv_pending_, Token}) of undefined -> []; W_ -> W_ end,
    [From_ ! {bv_reply, Ref_, (bv_mod_()):bv_read_(bv_my_class_(), Token)} || {From_, Ref_} <- lists:reverse(Waiting_)],
    ok.
bv_join_all_() ->
    Joins_ = case erase(bv_joins_) of undefined -> []; J_ -> J_ end,
    [bv_spawn_sync_(P_) || P_ <- lists:reverse(Joins_)],
    ok.
%% A class calling one of its file's dependencies: the file actor posts the call, from
%% the class's scope and under the class's own id, and hands it the reply, which
%% names that scope (notes/from-names-the-sending-scope-2026-11-29.md).
bv_outer_call_(Msg, Silent) ->
    case bv_outer_() of
        Self_ when Self_ =:= self() -> bv_outer_send_(Msg, Silent);
        Outer_ ->
            Id_ = integer_to_binary(bv_next_seq_()),
            %% A read made answering a subscription goes out as a $sub (bv_sub_read_).
            case bv_sub_read_(Msg#{<<"id">> => Id_}) of
                kept -> {kept, Kept_} = erase({bv_kept_, Id_}), Kept_;
                Msg2_ ->
                    Outer_ ! {bv_outer_post, self(), Msg2_, Silent},
                    case Silent of
                        true -> null;
                        false -> R_ = bv_response_(bv_await_line_from_(Id_)), bv_dep_got_(Id_, R_), R_
                    end
            end
    end.
%% The message is out before we ask for the next line, which says we're idle.
bv_outer_post_(Pid, Msg, Silent) ->
    Out_ = bv_text_msg_(bv_wire_out_(bv_lift_(Pid, Msg)), fun bv_text_esc_/1),
    io:put_chars([json_line_(Out_), $\n]),
    %% A class's $sub: each later reply is the class's (bv_notify), until its $unsub. Its id is
    %% the class's, so it's kept under the class's scope too, which its replies name (\`to\`):
    %% never under ours, which a subscription of our own may hold (bv_reply_sub_key_).
    Key_ = {maps:get(<<"fr">>, Out_, undefined), maps:get(<<"id">>, Out_)},
    %% A class's \`sub\` statement (\`{sub, At}\`, bv_sub_post_): every reply is the class's, its first
    %% too, read by the dependency it's from, \`At\`.
    case {maps:get(<<"op">>, Out_, null), Silent} of
        {[_, <<"$sub">>], false} -> put({pending_subscribe, Key_}, fun(Re_) -> Pid ! {bv_notify, maps:get(<<"id">>, Out_), Re_} end);
        {<<"$sub">>, false} -> put({pending_subscribe, Key_}, fun(Re_) -> Pid ! {bv_notify, maps:get(<<"id">>, Out_), Re_} end);
        {_, {sub, At_}} ->
            put({pending_subscribe_at, Key_}, At_),
            put({pending_subscribe, Key_}, fun(Re_) -> Pid ! {bv_notify, maps:get(<<"id">>, Out_), Re_} end);
        {<<"$unsub">>, _} -> erase({pending_subscribe, Key_}), erase({pending_subscribe_at, Key_});
        _ -> ok
    end,
    case Silent of
        false -> bv_add_line_waiter_(Pid, maps:get(<<"fr">>, Out_, undefined), maps:get(<<"id">>, Out_));
        _ -> ok
    end.
%% A \`sub\` to a dependency, sent: a file actor writes it; a class's goes by its file actor, which
%% posts it as its own and passes each reply on (bv_outer_post_). \`At\`, the dependency, reads
%% the replies' own types (bv_sub_unwire_).
bv_sub_post_(Msg, At) ->
    case bv_outer_() of
        Self_ when Self_ =:= self() -> io:put_chars([json_line_(bv_reply_from_(Msg)), $\n]);
        Outer_ -> Outer_ ! {bv_outer_post, self(), Msg, {sub, At}}
    end.
%% The dependency a subscription's reply is from: kept under the class's scope for a class's
%% (bv_outer_post_), else under its id.
bv_sub_at_(Message, Id) ->
    case get({pending_subscribe_at, bv_reply_sub_key_(Message, Id)}) of
        undefined -> get({pending_subscribe_at, Id});
        At_ -> At_
    end.
%% A class's call goes out as ours, so its relative addresses and tags are
%% translated as we translate what it replies: under its address, when we
%% published it.
bv_lift_(Pid, Msg0) ->
    Msg = bv_name_holes_(Pid, Msg0),
    case get({bv_addr_of, Pid}) of
        undefined -> Msg;
        A_ -> bv_text_msg_(maps:map(fun(<<"to">>, V_) -> V_; (<<"ty">>, V_) -> bv_local_tag_(V_, A_); (_, V_) -> bv_under_payload_(V_, A_) end,
                  bv_text_msg_(Msg, fun bv_text_esc_/1)), fun bv_text_unesc_/1)
    end.
%% A reactive hole of a class's ({bv_hole, Name}) is its closure, #<:Name>, which the
%% lift names under its address: published first, as it's first needed.
bv_name_holes_(Pid, Msg) ->
    case bv_has_hole_(Msg) of
        false -> Msg;
        true ->
            case bv_wire_own_(Pid) of
                <<"#<:", _/binary>> -> bv_holes_(Msg);
                _ -> error(hole_of_an_actor_with_no_address)
            end
    end.
bv_has_hole_({bv_hole, _}) -> true;
bv_has_hole_({bv_hole, _, _}) -> true;
bv_has_hole_(L) when is_list(L) -> lists:any(fun bv_has_hole_/1, L);
bv_has_hole_(M) when is_map(M) -> lists:any(fun bv_has_hole_/1, maps:values(M));
bv_has_hole_(_) -> false.
bv_holes_({bv_hole, N}) -> <<"#<:", N/binary, ">">>;
bv_holes_({bv_hole, N, _}) -> <<"#<:", N/binary, ">">>;
bv_holes_(L) when is_list(L) -> [bv_holes_(X) || X <- L];
bv_holes_(M) when is_map(M) -> maps:map(fun(_, X) -> bv_holes_(X) end, M);
bv_holes_(V) -> V.
bv_outer_send_(Msg, Silent) ->
    Seq_ = bv_next_seq_(),
    Id_ = integer_to_binary(Seq_),
    bv_put_request_(bv_wire_out_(Msg#{<<"id">> => Id_})),
    case Silent of true -> null; false -> await_response_(Id_) end.
%% The reply to a message this actor sent on the wire: {re, Message}, {ex, Message}
%% or eof. Anything else that comes meanwhile is handled as it comes, or, while the body
%% runs, kept for after it.
bv_await_line_(Id) ->
    To_ = erase({bv_sent_from_, Id}),
    case bv_outer_() of
        Self_ when Self_ =:= self() ->
            case lists:partition(fun({line, M_}) -> bv_reply_to_(M_, To_, Id); (_) -> false end, bv_line_q_()) of
                {[{line, M_} | _], Rest_} -> put(bv_line_q_, Rest_), bv_reply_kind_(M_);
                _ -> bv_want_line_(), bv_await_line_loop_(To_, Id)
            end;
        Outer_ ->
            Outer_ ! {bv_await_line, self(), To_, Id},
            bv_await_line_from_(Id)
    end.
%% A class waiting on its file actor for a reply still answers the classes declared in it,
%% and a request on the wire (a host reading a reactive hole of its element, say).
bv_await_line_from_(Id) ->
    receive
        {bv_line, Id, eof} -> eof;
        {bv_line, Id, M_} -> bv_reply_kind_(M_);
        {bv_dispatch_wire, WFrom_, WOp_, WMsg_, WPayload_, WId_} -> (get(bv_wire_in_))(WFrom_, WOp_, WMsg_, WPayload_, WId_), bv_await_line_from_(Id);
        %% While it waits, the file actor may ask it (which class it is, to publish it).
        {bv_get, GFrom_, GKey_, GRef_} -> GFrom_ ! {bv_reply, GRef_, get(GKey_)}, bv_await_line_from_(Id);
        {bv_outer_get, OFrom_, OKey_, ORef_} -> bv_answer_outer_(OFrom_, OKey_, ORef_), bv_await_line_from_(Id);
        {bv_outer_sub, SFrom_, SKey_, SId_, SRef_} -> bv_answer_outer_sub_(SFrom_, SKey_, SId_, SRef_), bv_await_line_from_(Id);
        {bv_outer_unsub, UFrom_, UKey_, UId_} -> bv_answer_outer_unsub_(UFrom_, UKey_, UId_), bv_await_line_from_(Id);
        {bv_outer_op, PFrom_, PClass_, POp_, PPayload_, PRef_} -> bv_answer_outer_op_(PFrom_, PClass_, POp_, PPayload_, PRef_), bv_await_line_from_(Id)
    end.
bv_await_line_loop_(To, Id) ->
    receive
        {io_reply, LRef_, LData_} ->
            case bv_take_line_(LRef_, LData_) of
                eof -> eof;
                T_ when T_ =:= taken; T_ =:= handed -> bv_want_line_(), bv_await_line_loop_(To, Id);
                {line, M_} ->
                    case bv_reply_to_(M_, To, Id) of
                        true -> bv_reply_kind_(M_);
                        false ->
                            %% A reply to a subscription relayed by a \`use\` name, its \`ex\` too, goes back
                            %% as it comes, in the order it came (bv_use_sub_reply_).
                            Relayed_ = not maps:is_key(<<"op">>, M_) andalso get({bv_use_sub_, maps:get(<<"id">>, M_, null)}) =/= undefined,
                            case Relayed_ of
                                true -> (bv_mod_()):bv_use_sub_reply_(M_), bv_want_line_(), bv_await_line_loop_(To, Id);
                                false ->
                            case maps:is_key(<<"re">>, M_) of
                                %% Another reply isn't this wait's: it's queued for the idle loop, which may
                                %% be waiting on it (the reply to a construction made as the file starts).
                                true -> put(bv_line_q_, bv_line_q_() ++ [{line, M_}]), bv_want_line_(), bv_await_line_loop_(To, Id);
                                false ->
                                    case get(bv_in_body_) =:= true andalso not bv_called_back_(M_) of
                                        %% While the body runs, a message waits for it to end, but for a call at a
                                        %% function the body passed out: that one is inside the body's own call.
                                        true -> put(bv_line_q_, bv_line_q_() ++ [{line, M_}]), bv_want_line_(), bv_await_line_loop_(To, Id);
                                        %% A call served while this waits may itself wait, and queue this wait's reply.
                                        _ -> (bv_mod_()):dispatch(M_), bv_await_queued_(To, Id)
                                    end
                            end
                            end
                    end
            end;
        ${serveClasses('bv_await_line_loop_(To, Id)')}
    end.
%% This wait's reply if it's queued, else the next line.
bv_await_queued_(To, Id) ->
    case lists:partition(fun({line, M_}) -> bv_reply_to_(M_, To, Id); (_) -> false end, bv_line_q_()) of
        {[{line, M_} | _], Rest_} -> put(bv_line_q_, Rest_), bv_reply_kind_(M_);
        _ -> bv_want_line_(), bv_await_line_loop_(To, Id)
    end.
%% The file actor's next message of its own. Before it asks for one, what it launched
%% into its classes has finished, unless one of them is waiting on the wire too.
bv_next_line_() ->
    case bv_line_q_() of
        [L_ | Rest_] -> put(bv_line_q_, Rest_), L_;
        [] ->
            case bv_launched_() of [] -> bv_want_line_(); _ -> ok end,
            receive
                {io_reply, LRef_, LData_} ->
                    case bv_take_line_(LRef_, LData_) of
                        T_ when T_ =:= taken; T_ =:= handed -> bv_next_line_();
                        L_ -> L_
                    end;
                {bv_reply, LId_, _} -> bv_landed_(LId_), bv_next_line_();
                {bv_error, LId_, _} -> bv_landed_(LId_), bv_next_line_();
                {bv_notify, SubId_, Re_} ->
                    case get({pending_subscribe, SubId_}) of
                        F_ when is_function(F_) -> F_(Re_);
                        _ -> ok
                    end,
                    bv_next_line_();
                ${serveClasses('bv_next_line_()')}
            end
    end.
%% A tag from an actor we published, relative to it: :* is its class (self::class),
%% which we know, so we reduce it; any other relative tag goes under its address.
%% A type's tag names its authority from the file actor (:Point, :W:X), so it
%% stays as it is. A global tag passes.
bv_local_tag_(<<":*">>, Addr) -> bv_addr_class_(Addr);
bv_local_tag_(<<":", _/binary>> = T, Addr) ->
    case (bv_mod_()):bv_type_name(T) of undefined -> bv_addr_under_(T, Addr); _ -> T end;
bv_local_tag_(L, Addr) when is_list(L) -> [bv_local_tag_(X, Addr) || X <- L];
bv_local_tag_(M, Addr) when is_map(M) -> maps:map(fun(_, X) -> bv_local_tag_(X, Addr) end, M);
bv_local_tag_(T, _) -> T.
%% An address is a reply's one value, as any other is: re: <<"#<…>">>, ty: T. A
%% self-return with no tag is the file's, which no \`new\` built: \`*\`.
%% Text is plain in a program. On the wire a literal #< is \\#< and a literal \\ is \\\\
%% (notes/wire-text-and-addresses-2026-11-27.md): a value tagged Text is escaped going
%% out and unescaped coming in, walked alongside its tag.
%% A Blob is its bytes; on the wire, their base64 (notes/blob-wire-form-2026-12-15.md), made by
%% the same walk: a leaf tagged Blob reaches F as {bv_blob, Bytes}, and nothing in it is escaped.
bv_text_esc_({bv_blob, B}) -> base64:encode(B);
bv_text_esc_(B) -> binary:replace(binary:replace(B, <<"\\\\">>, <<"\\\\\\\\">>, [global]), <<"#<">>, <<"\\\\#<">>, [global]).
%% Text off the wire is NFC, as all Text in a program is (notes/text-normalization-2026-12-02.md).
%% Base64 that doesn't decode is left as it came: the message is malformed (bv_bad_blob_).
bv_text_unesc_({bv_blob, B}) -> case bv_b64_ok_(B) of true -> base64:decode(B); false -> B end;
bv_text_unesc_(B) -> unicode:characters_to_nfc_binary(bv_text_unesc_(B, <<>>)).
bv_text_unesc_(<<"\\\\\\\\", R/binary>>, Acc) -> bv_text_unesc_(R, <<Acc/binary, "\\\\">>);
bv_text_unesc_(<<"\\\\#<", R/binary>>, Acc) -> bv_text_unesc_(R, <<Acc/binary, "#<">>);
bv_text_unesc_(<<C, R/binary>>, Acc) -> bv_text_unesc_(R, <<Acc/binary, C>>);
bv_text_unesc_(<<>>, Acc) -> Acc.
%% A Blob's wire form: standard padded base64 (RFC 4648 §4), strictly, the unused bits of its last
%% digit zero.
bv_b64_ok_(B) -> re:run(B, "^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/][AQgw]==|[A-Za-z0-9+/]{2}[AEIMQUYcgkosw048]=)?$", [{capture, none}]) =:= match.
%% Whether a message holds, under a Blob tag, a string that isn't base64: it is malformed.
bv_bad_blob_(M) ->
    try bv_text_msg_(M, fun({bv_blob, B}) -> case bv_b64_ok_(B) of true -> B; false -> throw(bv_bad_blob) end; (B) -> B end), false
    catch throw:bv_bad_blob -> true end.
bv_text_map_(V, <<"Text">>, F) when is_binary(V) -> F(V);
bv_text_map_(V, <<"Blob">>, F) when is_binary(V) -> F({bv_blob, V});
bv_text_map_({bv_dyn, V, <<"Blob">>}, <<"Blob">>, F) when is_binary(V) -> {bv_dyn, F({bv_blob, V}), <<"Blob">>};
%% A List, by its type (each element an El) or, in a message's form, its tag (its elements' tags
%% by position; one element's, that element).
bv_text_map_(V, [<<"%t">>, <<"List">>, _] = T, F) ->
    case bv_list_el_(T) of
        undefined ->
            case bv_list_tags_(T, 0) of
                [One_] -> bv_text_map_(V, One_, F);
                Tags_ when is_list(V), length(Tags_) =:= length(V) -> bv_text_zip_(V, Tags_, F);
                _ -> V
            end;
        El when is_list(V) -> [bv_text_map_(X, El, F) || X <- V];
        _ -> V
    end;
%% An optional Text, or a union holding Text: a binary there is the Text.
%% A Map in its wire form, its pairs: each key and value by its entry's tag.
bv_text_map_(V, [<<"%t">>, <<"Map">> | _] = T, F) ->
    case bv_map_pairs_(T, V) of
        undefined -> V;
        Ps_ ->
            Tags_ = bv_map_tags_(T, length(Ps_)),
            case length(Tags_) =:= length(Ps_) of
                false -> V;
                true ->
                    Out_ = lists:zipwith(fun([K_, X_], [KT_, XT_]) -> [bv_text_map_(K_, KT_, F), bv_text_map_(X_, XT_, F)] end, Ps_, Tags_),
                    case Ps_ =:= V of true -> Out_; false -> hd(Out_) end
            end
    end;
bv_text_map_(V, [<<"%opt">>, T], F) when V =/= null -> bv_text_map_(V, T, F);
bv_text_map_(V, [<<"%or">> | Ms], F) when is_binary(V) ->
    case lists:member(<<"Text">>, Ms) of true -> F(V); false -> V end;
bv_text_map_(V, [<<"%", _/binary>> | _], _) -> V;
%% A typed value in its wire form, its positionals and named map: each field by its type. One of
%% a type of one positional field, with no named part, is that field's value.
bv_text_map_(V, T, F) when is_binary(T) ->
    case (bv_mod_()):bv_type_name(T) of
        undefined -> V;
        K ->
            case {(bv_mod_()):bv_type_fields(K), (bv_mod_()):bv_type_tys(K)} of
                %% Named values alone come as their map.
                {Fs, Tys} when is_map(V), not is_map_key(<<"__type">>, V), is_list(Fs), is_list(Tys) ->
                    case bv_text_map_wire_([V], Fs, Tys, F) of [V2_] -> V2_; _ -> V end;
                {Fs, [Ty1 | _]} when is_list(Fs), not is_map(V) ->
                    case bv_pos_(Fs) =:= 1 andalso not bv_type_tuple_(V, bv_list_field_(K), length(Fs)) of
                        true -> bv_text_map_(V, Ty1, F);
                        false -> bv_text_map_wire_(V, Fs, (bv_mod_()):bv_type_tys(K), F)
                    end;
                _ -> V
            end
    end;
bv_text_map_(V, T, F) when is_list(V), is_list(T) -> bv_text_zip_(V, T, F);
bv_text_map_(V, T, F) when is_map(V), is_map(T) ->
    maps:map(fun(K, X) -> case maps:find(K, T) of {ok, TK} -> bv_text_map_(X, TK, F); error -> X end end, V);
bv_text_map_(V, _, _) -> V.
bv_text_map_wire_(V, _, _, _) when not is_list(V) -> V;
bv_text_map_wire_(V, Fs, Tys, F) when is_list(Fs), is_list(Tys) ->
    Pos = bv_pos_(Fs),
    {PosTys, NamedTys} = lists:split(Pos, Tys),
    {Vals, Named} = bv_wire_split_(V, Pos, length(Fs)),
    PosOut = bv_text_zip_(Vals, PosTys, F),
    case map_size(Named) of
        0 -> PosOut;
        _ -> PosOut ++ [bv_text_map_(Named, maps:from_list(lists:zip(lists:nthtail(Pos, Fs), NamedTys)), F)]
    end;
bv_text_map_wire_(V, _, _, _) -> V.
bv_text_zip_([V | Vs], [T | Ts], F) -> [bv_text_map_(V, T, F) | bv_text_zip_(Vs, Ts, F)];
bv_text_zip_(Vs, _, _) -> Vs.
bv_text_out_(V, null) -> V;
bv_text_out_(V, T) -> bv_text_map_(V, T, fun bv_text_esc_/1).
%% A message off the wire: its reply's re, and its request's args, by their ty.
bv_text_in_msg_(M) -> bv_text_msg_(M, fun bv_text_unesc_/1).
%% Each Text in a message, its reply's re and its request's args, by their ty, through F.
bv_text_msg_(M, F) when is_map(M) ->
    Ty = maps:get(<<"ty">>, M, null),
    M1 = case {maps:find(<<"re">>, M), Ty} of
        {{ok, Re}, T} when T =/= null -> M#{<<"re">> => bv_text_map_(Re, T, F)};
        _ -> M
    end,
    case {maps:find(<<"op">>, M1), Ty} of
        {{ok, [Args, Name]}, TA} when TA =/= null, is_list(Args) -> M1#{<<"op">> => [bv_text_map_(Args, bv_arg_tags_(Args, TA), F), Name]};
        _ -> M1
    end;
bv_text_msg_(M, _) -> M.
%% A reply's values and tags as its message holds them (bv_msg_tagged_), from them as the
%% program holds them: none, with no tags, as they are.
bv_tag_re_({Re, null}) -> {Re, null};
bv_tag_re_({Re, Ty}) -> bv_msg_tagged_(Re, Ty).
%% A reply as it goes on the wire, as it is held: named values only are their map, its ty their
%% tags' map; one value is that value, its tag alone.
bv_wrap_reply_(<<"#<:>">> = Re, null) -> {Re, <<"*">>};
bv_wrap_reply_(Re, Ty) -> {Re, Ty}.
%% A reply's tag, by the reply as held: a tuple as its one value is the reply, its shape's tag
%% reduced as a reply's is.
bv_held_ty_({Pos, Named}, [T]) when is_list(Pos), is_list(Named) ->
    case bv_lone_tag_([T]) of true -> [T]; false -> T end;
bv_held_ty_(_, Ty) -> Ty.
%% A request from another actor that names where it went: its reply comes from there
%% (bv_reply_from_), each update of a subscription's too.
bv_note_reply_from_(M) when is_map(M) ->
    Op_ = case maps:get(<<"op">>, M, null) of O_ when is_binary(O_) -> O_; L_ when is_list(L_), L_ =/= [] -> lists:last(L_); _ -> null end,
    case {Op_, maps:get(<<"to">>, M, null), maps:get(<<"fr">>, M, null), maps:get(<<"id">>, M, null)} of
        {null, _, _, _} -> ok;
        {_, To_, <<"__", _/binary>>, _} when is_binary(To_) -> ok;
        %% An \`$unsub\` has its subscription's id: what that one keeps stays until it is ended.
        {<<"$unsub">>, To_, From_, Id_} when is_binary(To_), is_binary(From_), Id_ =/= null ->
            put({bv_unsub_from, From_, Id_}, To_);
        {_, To_, From_, Id_} when is_binary(To_), To_ =/= <<>>, To_ =/= <<":">>, is_binary(From_), Id_ =/= null ->
            put({bv_reply_from, From_, Id_}, {To_, Op_ =:= <<"$sub">> orelse Op_ =:= <<"$sub.">>});
        _ -> ok
    end;
bv_note_reply_from_(_) -> ok.
%% A request as it leaves, its Text escaped by its tags (bv_text_msg_); where it went is kept, under
%% which its reply's own types are read (bv_response_).
bv_reply_from_(M) when is_map(M) -> bv_fn_note_msg_(M), bv_reply_from_noted_(M);
bv_reply_from_(M) -> M.
bv_reply_from_noted_(#{<<"op">> := _, <<"id">> := Id_} = M) ->
    put({bv_sent_from_, Id_}, maps:get(<<"fr">>, M, undefined)),
    put({bv_sent_to_, Id_}, maps:get(<<"to">>, M, undefined)),
    bv_text_msg_(M, fun bv_text_esc_/1);
bv_reply_from_noted_(#{<<"op">> := _} = M) -> bv_text_msg_(M, fun bv_text_esc_/1);
bv_reply_from_noted_(M) when is_map(M) ->
    case (not maps:is_key(<<"op">>, M)) andalso (maps:is_key(<<"re">>, M) orelse maps:is_key(<<"ex">>, M)) andalso not maps:is_key(<<"fr">>, M) of
        true ->
            K_ = {bv_reply_from, maps:get(<<"to">>, M, null), maps:get(<<"id">>, M, null)},
            case maps:get(<<"ex">>, M, null) of
                %% An \`$unsub\` that failed: from where it named, its subscription's as it was.
                #{<<"$unsub">> := _} ->
                    case erase({bv_unsub_from, maps:get(<<"to">>, M, null), maps:get(<<"id">>, M, null)}) of
                        UTo_ when is_binary(UTo_) -> M#{<<"fr">> => UTo_};
                        _ -> M
                    end;
                _ ->
                    case get(K_) of
                        {To_, Keep_} ->
                            case Keep_ andalso not maps:is_key(<<"ex">>, M) of true -> ok; false -> erase(K_) end,
                            M#{<<"fr">> => To_};
                        _ -> M
                    end
            end;
        false -> M
    end;
bv_reply_from_noted_(M) -> M.
%% A function of ours whose value leaves us (\`#<:~g>\`, tagged \`%f\`) is answered at its address
%% from then on, as an instance is once it's published (bv_fn_admit_).
bv_fn_note_msg_(M) ->
    Ty_ = maps:get(<<"ty">>, M, null),
    case M of
        #{<<"op">> := [Args_ | [_ | _]]} when Ty_ =/= null -> bv_fn_note_(Args_, Ty_), bv_fn_note_(Args_, [Ty_]);
        #{<<"re">> := Re_} when Ty_ =/= null -> bv_fn_note_(Re_, Ty_);
        _ -> ok
    end.
bv_fn_note_({bv_dyn, V, _}, T) -> bv_fn_note_(V, T);
bv_fn_note_(<<"#<:", R/binary>>, [<<"%f">> | _]) when byte_size(R) > 1 ->
    put({bv_fn_out_, binary:part(R, 0, byte_size(R) - 1)}, true);
bv_fn_note_([<<"%", _/binary>> | _], _) -> ok;
bv_fn_note_(V, T) when is_list(V), is_list(T), length(V) =:= length(T) -> lists:foreach(fun({X, Y}) -> bv_fn_note_(X, Y) end, lists:zip(V, T));
bv_fn_note_(V, T) when is_map(V), is_map(T) -> maps:foreach(fun(K, Y) -> case maps:find(K, V) of {ok, X} -> bv_fn_note_(X, Y); error -> ok end end, T);
bv_fn_note_(_, _) -> ok.
%% A call at the address of a function of ours whose value has left us: made as one of ours,
%% its reply going where the call came from.
bv_fn_admit_(<<":", At/binary>>, Op, From) when is_binary(Op) ->
    case get({bv_fn_out_, At}) =:= true andalso lists:last(binary:split(At, <<":">>, [global])) =:= Op of
        true -> <<"__bv_internal">>;
        false -> From
    end;
bv_fn_admit_(_, _, From) -> From.
%% Whether a request is a call at a function of ours whose value has left us.
bv_called_back_(#{<<"to">> := <<":", _/binary>> = To, <<"op">> := Op}) ->
    Name_ = case Op of N_ when is_binary(N_) -> N_; L_ when is_list(L_), L_ =/= [] -> lists:last(L_); M_ when is_map(M_), map_size(M_) =:= 1 -> hd(maps:keys(M_)); _ -> none end,
    is_binary(Name_) andalso bv_fn_admit_(To, Name_, none) =/= none;
bv_called_back_(_) -> false.
%% A call from outside: its tags are checked, and its reply keeps its tag. Args (any but
%% the tuple of nothing) need their tags, as at the file's own dispatch. Its reply
%% comes from where the call went, under the actor.
bv_forward_(Pid, Addr, Op, Message, Payload, Id, From) ->
    erase({bv_reply_from, From, Id}),
    erase({bv_unsub_from, From, Id}),
    RFrom_ = case maps:get(<<"to">>, Message, null) of T0_ when is_binary(T0_), T0_ =/= <<>>, T0_ =/= <<":">> -> T0_; _ -> <<":", Addr/binary>> end,
    Base_ = #{<<"id">> => Id, <<"to">> => From, <<"fr">> => RFrom_},
    case Payload =/= #{} andalso Payload =/= [] andalso not maps:is_key(<<"ty">>, Message) andalso bv_wire_op_(Op) =/= <<"$extend">> andalso not maps:is_key(<<"as">>, Message) of
        true -> io:put_chars([json_line_(bv_reply_from_(Base_#{<<"ex">> => #{bv_ex_key_(Op) => <<"schema_required">>}})), $\n]);
        false ->
            %% At the instance's entry (\`C:1:[k]\`): its [...] handler, the key first, as for ours.
            {EOp_, EMsg_, EPay_} = bv_entry_op_(Op, Message, Payload),
            Pid ! {bv_dispatch_wire, self(), EOp_, EMsg_, EPay_, Id},
            R_ = bv_await_wire_(Id),
            bv_drain_notify_(),
            Write_ = erase(bv_write_),
            case R_ of
                %% A write: quiet, or answered with the address it wrote (bv_write_in_).
                _ when Write_ =:= quiet -> ok;
                {ok, _, _} when is_tuple(Write_), element(1, Write_) =:= reply ->
                    {reply, WA_, WT_} = Write_,
                    io:put_chars([json_line_(bv_reply_from_(Base_#{<<"re">> => WA_, <<"ty">> => WT_})), $\n]);
                {ok, null, null} -> ok;
                %% A self-return: we made this actor, so we name it and its class, as for #new.
                {ok, <<"#<:>"/utf8>>, _} ->
                    io:put_chars([json_line_(bv_reply_from_(Base_#{<<"re">> => <<"#<:", Addr/binary, ">">>, <<"ty">> => bv_addr_class_(Addr)})), $\n]);
                %% Its relative addresses, "me" among them, go under it.
                %% An actor of ours it names is named by us, with its type.
                {ok, V_, Tag_} ->
                    %% Leaving us, each value as the wire takes it (bv_out_).
                    {W0_, WTag_} = bv_tag_re_(bv_wrap_reply_(bv_out_(V_), Tag_)),
                    W_ = bv_text_out_(W0_, WTag_),
                    U_ = bv_under_payload_(W_, Addr),
                    Re_ = bv_wire_own_(U_),
                    Resp_ = case bv_wire_own_ty_(U_, case WTag_ of null -> null; _ -> bv_local_tag_(WTag_, Addr) end) of
                        null -> Base_#{<<"re">> => Re_};
                        T_ -> Base_#{<<"re">> => Re_, <<"ty">> => T_}
                    end,
                    io:put_chars([json_line_(bv_reply_from_(Resp_)), $\n]);
                {failed, F_} -> io:put_chars([json_line_(bv_reply_from_(Base_#{<<"ex">> => #{bv_ex_key_(Op) => F_}})), $\n])
            end
    end.
%% A subscribe carries its whole message (op args, ty) and its id.
bv_inst_sub_(Pid, Op, Msg, Payload, Id) when is_pid(Pid) ->
    Pid ! {bv_dispatch_msg, self(), Op, Msg, Payload, Id},
    R_ = bv_await_(Id),
    bv_drain_notify_(),
    R_;
bv_inst_sub_(_, _, _, _, _) -> null.
%% Wait for a freshly spawned instance to finish its init (it handles the
%% sync only once in its loop).
bv_spawn_sync_(Pid) ->
    Pid ! {bv_init_sync, self()},
    bv_await_ready_(Pid).
bv_await_ready_(Pid) ->
    receive {bv_ready, Pid} -> Pid; {bv_init_failed, Pid} -> error(bv_call_failed);
        ${serveClasses('bv_await_ready_(Pid)')};
        ${asideLine('bv_await_ready_(Pid)')} end.
bv_await_wire_(Id) ->
    receive {bv_wire_reply, Id, Re_, Ty_} -> {ok, Re_, Ty_}; {bv_error, Id, Fail_} -> {failed, Fail_};
        ${serveClasses('bv_await_wire_(Id)')};
        ${asideLine('bv_await_wire_(Id)')} end.

%% ── Type matching ───────────────────────────────────────────────────────────
%% A type value's tag is its address (or the alias spelling of its authority);
%% the parameter spells the type as the source does (Point, Svc::Point). Both
%% come to the type's key.
type_member_of(Actual, Expected) when Actual =:= Expected -> true;
%% Anything holds any value but null; Anything? is its union with null.
type_member_of(<<"null">>, <<"Anything">>) -> false;
type_member_of(null, <<"Anything">>) -> false;
type_member_of(_, <<"Anything">>) -> true;
%% A tagged form (notes/wire-tagged-forms-2026-11-24.md): a union expects any of its
%% members (an actual one, each of its own); a generic, its name and parameters; a shape,
%% its entries.
type_member_of([<<"%or">> | As], Expected) -> lists:all(fun(A) -> type_member_of(A, Expected) end, As);
type_member_of(Actual, [<<"%or">> | Ms]) -> lists:any(fun(M) -> type_member_of(Actual, M) end, Ms);
%% A Map's tag, its entries' by position: each key and value a member of the Map type's.
type_member_of([<<"%t">>, <<"Map">>], [<<"%t">>, <<"Map">> | _]) -> true;
type_member_of([<<"%t">>, <<"Map">>, AP] = Actual, [<<"%t">>, <<"Map">>, [EK, EV]]) ->
    lists:all(fun([AK, AV]) -> type_member_of(AK, EK) andalso type_member_of(AV, EV); (_) -> false end,
        case bv_map_one_(Actual) of true -> [AP]; false -> AP end);
%% A List's tag, its elements' by position: each a member of the List type's element type.
type_member_of([<<"%t">>, <<"List">> | _] = Actual, [<<"%t">>, <<"List">>, _] = Expected)
        when Actual =:= [<<"%t">>, <<"List">>]; length(Actual) =:= 3 ->
    case {bv_list_el_(Actual), bv_list_el_(Expected)} of
        {undefined, undefined} -> Actual =:= Expected;
        {undefined, El_} -> lists:all(fun(A_) -> type_member_of(A_, El_) end, bv_list_tags_(Actual, 0));
        {AEl_, El_} -> type_member_of(AEl_, El_)
    end;
type_member_of([<<"%t">>, AN, AP], [<<"%t">>, EN, EP]) -> type_member_of(AN, EN) andalso bv_entries_of_(AP, EP);
type_member_of(_, [<<"%t">> | _]) -> false;
type_member_of(Actual, Expected) when is_list(Expected) ->
    (not bv_tagged_form_(Expected)) andalso bv_entries_of_(Actual, Expected);
%% \`*\` expects an actor, any actor: one no \`new\` built (\`*\`), or one tagged with
%% its maker's address (\`:C\`, \`./svc:C\`), which isn't a type's.
type_member_of(Actual, <<"*">>) when is_binary(Actual) ->
    ((bv_mod_()):bv_type_name(Actual) =:= undefined) andalso
        (Actual =:= <<"*">> orelse binary:match(Actual, [<<":">>, <<".">>]) =/= nomatch);
type_member_of(Actual, Expected) when is_binary(Expected) ->
    An = (bv_mod_()):bv_type_name(Actual),
    case (An =/= undefined) andalso (An =:= (bv_mod_()):bv_source_key(Expected)) of
        true -> true;
        false ->
            case binary:match(Expected, <<"|">>) of
                nomatch -> false;
                _ ->
                    Parts = binary:split(Expected, <<"|">>, [global]),
                    lists:any(fun(P) -> type_member_of(Actual, iolist_to_binary(string:trim(P))) end, Parts)
            end
    end;
type_member_of(_, _) -> false.

%% A tagged form: a list headed by a binary starting with %.
bv_tagged_form_([<<"%", _/binary>> | _]) -> true;
bv_tagged_form_(_) -> false.
%% Entry lists, entry by entry: positional ones in order, named ones by name.
bv_entries_of_(A, E) when is_list(A), is_list(E), length(A) =:= length(E) ->
    lists:all(fun({X, Y}) -> bv_entry_of_(X, Y) end, lists:zip(A, E));
bv_entries_of_(_, _) -> false.
bv_entry_of_(A, E) when is_map(E) ->
    is_map(A) andalso map_size(A) =:= map_size(E) andalso
        lists:all(fun({K, V}) -> case maps:find(K, A) of {ok, X} -> type_member_of(X, V); error -> false end end, maps:to_list(E));
bv_entry_of_(A, E) -> type_member_of(A, E).

%% A function is tagged with its signature ([<<"%f">>, Sig]): the same one, or any for Function.
bv_fn_tag_fits_([<<"%f">> | _] = Actual, Expected) -> Actual =:= Expected orelse Expected =:= <<"Function">>;
bv_fn_tag_fits_(_, _) -> false.

match_types(Message, Pairs) ->
    case maps:find(<<"ty">>, Message) of
        {ok, TypesObj} when is_map(TypesObj) ->
            lists:all(fun({Name, TypeName}) ->
                case maps:find(Name, TypesObj) of
                    {ok, V} -> bv_fn_tag_fits_(V, TypeName) orelse (is_list(V) andalso TypeName =:= <<"List">>) orelse type_member_of(V, TypeName);
                    _ -> false
                end
            end, Pairs);
        _ -> Pairs =:= []
    end.

match_types_positional(Message, PosTypes, NamedTypes) ->
    match_types_positional(Message, PosTypes, NamedTypes, length(PosTypes)).

match_types_positional(Message, PosTypes, NamedTypes, MinPos) ->
    match_types_positional(Message, PosTypes, NamedTypes, MinPos, length(PosTypes)).

%% A handler with a rest param: the params before it by their tags, and whatever comes after
%% them the rest's.
match_types_positional_rest(Message, PosTypes, NamedTypes) ->
    match_types_positional(Message, PosTypes, NamedTypes, length(PosTypes), any).

match_types_positional(Message, PosTypes, NamedTypes, MinPos, MaxPos) ->
    case maps:find(<<"ty">>, Message) of
        {ok, Ty} when Ty =/= null ->
            %% An all-named call's tags are the named map alone: no positionals. One value's
            %% is its tag alone.
            TypesArr = case Ty of M0 when is_map(M0) -> [M0]; T0 -> case bv_lone_tag_(T0) of true -> [T0]; false -> T0 end end,
            case is_list(TypesArr) of
                true ->
                    PosCount = length([X || X <- TypesArr, not is_map(X)]),
                    PosOk = PosCount >= MinPos andalso (MaxPos =:= any orelse PosCount =< MaxPos) andalso match_pos_types(TypesArr, lists:sublist(PosTypes, PosCount), 0),
                    NamedOk = case NamedTypes of
                        [] -> true;
                        _ ->
                            case lists:last(TypesArr) of
                                M when is_map(M) ->
                                    lists:all(fun({N, T}) ->
                                        case maps:find(N, M) of
                                            {ok, V} -> bv_fn_tag_fits_(V, T) orelse type_member_of(V, T);
                                            error -> true
                                        end
                                    end, NamedTypes);
                                _ -> true
                            end
                    end,
                    PosOk andalso NamedOk;
                false -> false
            end;
        _ -> PosTypes =:= [] andalso NamedTypes =:= []
    end.

match_pos_types(_, [], _) -> true;
match_pos_types(Arr, [T|Rest], I) ->
    case I < length(Arr) of
        true ->
            Actual = lists:nth(I+1, Arr),
            Ok = bv_fn_tag_fits_(Actual, T)
                orelse (is_list(Actual) andalso T =:= <<"List">>)
                orelse type_member_of(Actual, T),
            case Ok of
                true -> match_pos_types(Arr, Rest, I+1);
                false -> false
            end;
        false -> false
    end.

%% A reply whose whole value is one actor, <<"#<…>">>: the address, whatever its
%% tag (its class, or \`*\`).
bv_self_reply_(<<"#<", _/binary>> = Re, _Message) -> Re;
bv_self_reply_(Re, Message) ->
    Ty_ = maps:get(<<"ty">>, Message, null),
    bv_read_re_(Re, Ty_).

%% A read kept from the subscription's last evaluation is answered with what it holds.
await_response_(Id) ->
    case erase({bv_kept_, Id}) of
        {kept, Kept_} -> Kept_;
        undefined ->
            R_ = bv_response_(bv_await_line_(Id)),
            bv_dep_got_(Id, R_),
            R_
    end.

%% Reactive reads (notes/reactive-reads-2026-12-04.md). While a function is evaluated to
%% answer a $sub (bv_ans_ names the subscription: its target, id and subscriber), a read it
%% sends goes out as a $sub to what it reads (to and the op's name), with its args. Its first
%% reply is the read's value, held with the subscription; each later one evaluates the
%% subscription again (pending_subscribe). A read the last evaluation made is kept: nothing
%% is sent, and its value is what it holds. A write (!), a silent call (.) and an intrinsic
%% other than $get are sent as they are.
bv_put_request_(M) ->
    case bv_sub_read_(M) of
        kept -> ok;
        M2_ -> io:put_chars([json_line_(bv_reply_from_(M2_)), $\n])
    end.
bv_sub_read_(M) ->
    case get(bv_ans_) of
        undefined -> M;
        Sub_ ->
            %% One made after its subscriber left is plain: nothing is opened that would need ending.
            case bv_sub_live_(Sub_) andalso bv_read_sub_to_(M) of
                false -> M;
                plain -> M;
                {SubTo_, Args_} ->
                    Id_ = maps:get(<<"id">>, M),
                    Key_ = {SubTo_, Args_},
                    put({bv_seen_, Sub_}, [Key_ | bv_dict_list_({bv_seen_, Sub_})]),
                    case lists:keyfind(Key_, 1, bv_dict_list_({bv_deps_, Sub_})) of
                        {_, _, _, _, {value, V_}} -> put({bv_kept_, Id_}, {kept, V_}), kept;
                        {_, _, _, _, _} -> M;
                        false ->
                            put({bv_deps_, Sub_}, bv_dict_list_({bv_deps_, Sub_}) ++ [{Key_, Id_, SubTo_, maps:get(<<"fr">>, M, undefined), none}]),
                            put({bv_dep_of_, Id_}, Sub_),
                            put({pending_subscribe, Id_}, fun(Re_) -> bv_dep_published_(Sub_, Id_, Re_) end),
                            M#{<<"op">> => case Args_ of null -> <<"$sub">>; _ -> [Args_, <<"$sub">>] end, <<"to">> => SubTo_}
                    end
            end
    end.
bv_read_sub_to_(#{<<"op">> := Op, <<"to">> := To}) when is_binary(To), To =/= <<>> ->
    {Name_, Args_} = case Op of
        N_ when is_binary(N_) -> {N_, null};
        [A_, N_] when is_binary(N_) -> {N_, A_};
        _ -> {null, null}
    end,
    case {Name_, To} of
        {null, _} -> plain;
        {_, <<":", _/binary>>} -> plain;
        {<<"$get">>, _} -> {To, Args_};
        {<<"$", _/binary>>, _} -> plain;
        _ ->
            case binary:last(Name_) of
                $! -> plain;
                $. -> plain;
                _ -> {<<To/binary, ":", Name_/binary>>, Args_}
            end
    end;
bv_read_sub_to_(_) -> plain.
bv_dep_got_(Id, R) ->
    case get({bv_dep_of_, Id}) of
        undefined -> ok;
        Sub_ -> bv_dep_value_(Sub_, Id, R)
    end.
bv_dep_value_(Sub_, Id, V) ->
    put({bv_deps_, Sub_}, [case D_ of {K_, Id, T_, F_, _} -> {K_, Id, T_, F_, {value, V}}; _ -> D_ end || D_ <- bv_dict_list_({bv_deps_, Sub_})]).
%% A dependency published: its value is held, and the subscription evaluated again.
bv_dep_published_(Sub_, Id, Re) ->
    bv_dep_value_(Sub_, Id, Re),
    bv_republish_(Sub_, undefined).
%% A subscription's evaluation: one at a time. One asked for while another runs is run
%% once more when it ends. Its dependencies are compared with the last evaluation's when it
%% ends: those it didn't read again are given back, to be ended once its reply is out. A
%% subscription ended while it ran publishes nothing, and gives back all it holds.
bv_eval_sub_(Sub_, Fun_) ->
    put({bv_running_, Sub_}, true),
    put({bv_seen_, Sub_}, []),
    Saved_ = get(bv_ans_),
    put(bv_ans_, Sub_),
    Res_ = try Fun_() after bv_restore_(bv_ans_, Saved_), erase({bv_running_, Sub_}) end,
    Live_ = bv_sub_live_(Sub_),
    Seen_ = bv_dict_list_({bv_seen_, Sub_}),
    erase({bv_seen_, Sub_}),
    {Keep_, Gone_} = lists:partition(fun({K_, _, _, _, _}) -> Live_ andalso lists:member(K_, Seen_) end, bv_dict_list_({bv_deps_, Sub_})),
    put({bv_deps_, Sub_}, Keep_),
    case Live_ of
        true -> {Res_, Gone_};
        false -> erase({bv_again_, Sub_}), erase({bv_sub_disp_, Sub_}), {ended, Gone_}
    end.
%% A subscription's first arg, by its tags: an entry's key, {key, K}, or none.
bv_sub_key_(null, _) -> none;
bv_sub_key_(Args, Ty) ->
    case bv_arg_vals_(Args, Ty) of
        {[K_ | _], _} -> {key, K_};
        _ -> none
    end.
bv_sub_live_({Target_, Id_, From_}) ->
    lists:any(fun({I_, F_, _, _}) -> I_ =:= Id_ andalso F_ =:= From_; (_) -> false end, bv_dict_list_({cell_subs, Target_})).
%% A subscription evaluated again, for its subscriber, and its value published. \`Disp\`
%% answers it when it wasn't registered with one of its own.
bv_republish_({Target_, SId_, SFrom_} = Sub_, Disp) ->
    case get({bv_running_, Sub_}) of
        true -> put({bv_again_, Sub_}, true);
        _ ->
            case [R_ || {I_, F_, _, _} = R_ <- bv_dict_list_({cell_subs, Target_}), I_ =:= SId_, F_ =:= SFrom_] of
                [{_, _, Args_, Ty_} | _] ->
                    Disp_ = case get({bv_sub_disp_, Sub_}) of undefined -> Disp; D_ -> D_ end,
                    Op_ = case Args_ of null -> Target_; _ -> [Args_, Target_] end,
                    Msg_ = case Ty_ of null -> #{<<"id">> => SId_, <<"op">> => Op_}; _ -> #{<<"id">> => SId_, <<"op">> => Op_, <<"ty">> => Ty_} end,
                    {Res_, Gone_} = bv_eval_sub_(Sub_, fun() -> Disp_(Target_, Msg_, Args_, SId_, <<"__parent">>) end),
                    case Res_ of
                        {ok, Re_, Ty2_} -> bv_publish_(SId_, SFrom_, Re_, Ty2_);
                        _ -> ok
                    end,
                    bv_end_deps_(Gone_),
                    case erase({bv_again_, Sub_}) of true -> bv_republish_(Sub_, Disp); _ -> ok end;
                _ -> ok
            end
    end.
%% A publish to a subscription to a dependency's member (\`At\`, the dependency's address): its
%% values unwired by its tags, its own types (\`:T\`) read as the dependency's (\`At:T\`), as a
%% reply's are. Any other's values as they came.
bv_sub_unwire_(Message, At) when is_binary(At) ->
    Raw_ = maps:get(<<"ty">>, Message, null),
    %% Text came in plain where its tag was known (bv_text_in_msg_): a value of the dependency's
    %% own types only now.
    Re_ = bv_text_map_(maps:get(<<"re">>, Message, null), bv_own_tags_(Raw_, At), fun bv_text_unesc_/1),
    bv_read_re_(Re_, bv_tags_at_(Raw_, At));
bv_sub_unwire_(Message, _) ->
    case maps:get(<<"ty">>, Message, null) of
        null -> maps:get(<<"re">>, Message, null);
        Ty_ -> bv_msg_untag_(maps:get(<<"re">>, Message, null), Ty_)
    end.
%% Tags with only the dependency's own types kept (read as \`At:T\`), every other passed over.
bv_own_tags_(<<":", _/binary>> = T, At) when byte_size(T) > 1 -> <<At/binary, T/binary>>;
bv_own_tags_([<<"%t">>, <<"List">> | R], At) -> [<<"%t">>, <<"List">> | [bv_own_tags_(X, At) || X <- R]];
bv_own_tags_([<<"%opt">>, X], At) -> [<<"%opt">>, bv_own_tags_(X, At)];
bv_own_tags_(L, At) when is_list(L) -> [bv_own_tags_(X, At) || X <- L];
bv_own_tags_(M, At) when is_map(M) -> maps:map(fun(_, X) -> bv_own_tags_(X, At) end, M);
bv_own_tags_(_, _) -> <<"%pass">>.
bv_tags_at_(<<":", _/binary>> = T, At) when byte_size(T) > 1 -> <<At/binary, T/binary>>;
bv_tags_at_(L, At) when is_list(L) -> [bv_tags_at_(X, At) || X <- L];
bv_tags_at_(M, At) when is_map(M) -> maps:map(fun(_, X) -> bv_tags_at_(X, At) end, M);
bv_tags_at_(T, _) -> T.
%% Live text read as Text (notes/live-text-holes-2026-12-05.md): its parts joined, each hole of
%% ours its value now. A call's reply is its parts, one value each, or one value holding them.
bv_live_join_(Disp, {[V], _}) when is_list(V) -> bv_live_join_(Disp, V);
bv_live_join_(Disp, {Pos, _}) when is_list(Pos) -> bv_live_join_(Disp, Pos);
bv_live_join_(Disp, [P | _]) when is_list(P) -> bv_live_join_(Disp, P);
bv_live_join_(Disp, Parts) when is_list(Parts) ->
    iolist_to_binary([case P_ of {bv_hole, _, Op_} -> bv_str(bv_hole_value_(Disp, Op_)); _ -> bv_str(P_) end || P_ <- Parts]);
bv_live_join_(_, V) -> bv_str(V).
%% A live string's hole, evaluated by \`Disp\`: its value now (src/extract_passes.js).
bv_hole_value_(Disp, Op) ->
    case Disp(Op, #{<<"op">> => Op}, null, <<>>, <<"__parent">>) of
        {ok, Re_, Ty_} -> bv_re_one_(bv_re_((bv_mod_()):bv_unwire_reply(Re_, Ty_), Ty_));
        _ -> null
    end.
%% A subscription's value, to its subscriber: in process, or on the wire from the address
%% it subscribed to.
bv_publish_(SId_, SFrom_, Re_, Ty_) ->
    case SFrom_ of
        <<"__parent">> ->
            case get({pending_subscribe, SId_}) of F_ when is_function(F_) -> F_(bv_re_(Re_, Ty_)); _ -> ok end;
        P_ when is_pid(P_) -> P_ ! {bv_notify, SId_, bv_re_(Re_, Ty_)};
        _ ->
            %% Leaving us, each value as the wire takes it (bv_out_).
            {W_, WTy_} = bv_tag_re_(bv_wrap_reply_(bv_out_(Re_), case Ty_ of undefined -> null; _ -> Ty_ end)),
            {To_, At_} = case SFrom_ of {wire, WT_, WA_} -> {WT_, WA_}; _ -> {SFrom_, null} end,
            R0_ = #{<<"id">> => SId_, <<"re">> => W_, <<"to">> => To_},
            R1_ = case At_ of null -> R0_; _ -> R0_#{<<"fr">> => At_} end,
            R2_ = case WTy_ of null -> R1_; _ -> R1_#{<<"ty">> => WTy_} end,
            io:put_chars([json_line_(bv_reply_from_(R2_)), $\n])
    end.
%% A subscription's first answer. A publish asked for while it ran gives the latest.
bv_first_answer_(Sub_, Fun) ->
    {Res_, Gone_} = bv_eval_sub_(Sub_, Fun),
    bv_end_deps_(Gone_),
    case {erase({bv_again_, Sub_}), Res_} of
        {true, _} -> bv_first_answer_(Sub_, Fun);
        {_, ended} -> {ok, null, null};
        _ -> Res_
    end.
%% A subscription ended: what it holds is ended too, unless an evaluation of it is running,
%% which ends it when it's done.
bv_sub_ended_(Sub_) ->
    case get({bv_running_, Sub_}) of
        true -> ok;
        _ ->
            bv_end_deps_(bv_dict_list_({bv_deps_, Sub_})),
            erase({bv_deps_, Sub_}),
            erase({bv_sub_disp_, Sub_}),
            ok
    end.
bv_end_deps_(Deps) -> lists:foreach(fun bv_unsub_dep_/1, Deps).
bv_unsub_dep_({_, DId_, {child, Pid_, Op_}, _, _}) ->
    erase({pending_subscribe, DId_}),
    erase({bv_dep_of_, DId_}),
    %% Its reply lands as a launched call's does.
    Pid_ ! {bv_dispatch_msg, self(), {<<"$unsub">>, Op_}, #{<<"id">> => DId_, <<"op">> => <<"$unsub">>}, #{}, DId_},
    put(bv_launched_, [DId_ | bv_launched_()]);
bv_unsub_dep_({_, DId_, SubTo_, From_, _}) ->
    erase({pending_subscribe, DId_}),
    erase({bv_dep_of_, DId_}),
    M0_ = #{<<"id">> => DId_, <<"op">> => <<"$unsub">>, <<"to">> => SubTo_},
    M_ = case From_ of undefined -> M0_; _ -> M0_#{<<"fr">> => From_} end,
    %% A class's goes out through the actor that sent its $sub.
    case bv_outer_() of
        Self_ when Self_ =:= self() -> io:put_chars([json_line_(M_), $\n]);
        Outer_ -> Outer_ ! {bv_outer_post, self(), M_, true}
    end.
%% An incoming request is answered for itself, not as part of an evaluation it arrived in.
bv_outside_ans_(Fun) ->
    case erase(bv_ans_) of
        undefined -> Fun();
        Saved_ -> try Fun() after put(bv_ans_, Saved_) end
    end.
bv_dict_list_(K) -> case get(K) of undefined -> []; L_ -> L_ end.
bv_restore_(K, undefined) -> erase(K);
bv_restore_(K, V) -> put(K, V).
%% A reply off the wire, with its tags, which say how it unpacks as one Tuple (bv_object_reply_).
bv_response_(Line) ->
    case Line of
        {re, #{<<"re">> := bv_malformed} = Message} -> error({ex_response, Message});
        {re, Message} ->
            Ty_ = maps:get(<<"ty">>, Message, null),
            %% Text came in plain where its tag was known (bv_text_in_msg_): a value of the
            %% dependency's own types only now, read under where it was sent.
            Re_ = case {erase({bv_sent_to_, maps:get(<<"id">>, Message, null)}), Ty_} of
                {At_, T_} when is_binary(At_), T_ =/= null -> bv_text_map_(maps:get(<<"re">>, Message), bv_own_tags_(T_, At_), fun bv_text_unesc_/1);
                _ -> maps:get(<<"re">>, Message)
            end,
            bv_re_(bv_self_reply_(Re_, Message), Ty_);
        {ex, Message} -> error({ex_response, Message});
        eof -> null
    end.

%% The address a reply names, unbracketed: its one positional value, re: <<"#<…>">>, or that
%% beside named ones (a Dir's path). One with no address names its sender.
bv_new_reply_addr_(Message) ->
    case maps:get(<<"re">>, Message, null) of
        <<"#<", _/binary>> = A_ -> bv_to_addr_(A_);
        [<<"#<", _/binary>> = A_, N_] when is_map(N_) -> bv_to_addr_(A_);
        L_ when is_list(L_) -> maps:get(<<"fr">>, Message, null);
        _ -> null
    end.

%% The actor \`$new\` made, held as a value: its address, #<…>, as it goes on the wire.
bv_new_held_(null) -> null;
bv_new_held_(A) -> <<"#<", A/binary, ">">>.
await_new_response_(Id) ->
    case bv_await_line_(Id) of
        {re, #{<<"re">> := bv_malformed} = Message} -> error({ex_response, Message});
        {re, Message} -> bv_new_held_(bv_new_reply_addr_(Message));
        _ -> null
    end.
`;

// Reserved names used in generated Erlang dispatch code — user vars must not collide
const RESERVED_ERL_VARS = new Set([
  'Message', 'Payload', 'Id', 'From', 'OpVal', 'OpName', 'OpName0', 'HasPayload',
  'Result', 'Re', 'Resp', 'Resp0', 'Ex', 'TyRe', 'TyFirst',
  'S_pos', 'S_named', 'Args_pos', 'Args_named',
]);

function erlVarName(name) {
  // Erlang vars must start uppercase. camelCase → CamelCase, snake_case → Snake_case
  if (!name) return '_';
  // Private function names (#name) → Pv_name (# is not valid in Erlang identifiers)
  if (name.startsWith('#')) name = 'pv_' + name.slice(1);
  name = name.replace(/!/g, '__w').replace(/\./g, '__s');
  const base = name.charAt(0).toUpperCase() + name.slice(1);
  if (RESERVED_ERL_VARS.has(base)) return 'V_' + base;
  return base;
}

function erlString(s) {
  // Erlang binary string literal with UTF-8 encoding
  // A control character is escaped, so no literal spans lines: generated code is
  // re-indented, and a raw line break in a literal would take the indent in.
  const escaped = s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    .replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t');
  return `<<"${escaped}"/utf8>>`;
}

// A Float literal as Erlang reads one: a fraction always, before any exponent (\`4.0\`, \`1.0e-10\`).
function erlFloat(v) {
  const [m, e] = String(v).split('e');
  const mantissa = m.includes('.') ? m : `${m}.0`;
  return e === undefined ? mantissa : `${mantissa}e${e}`;
}

// A JSON value as an Erlang term: a map for an object, a list for an array.
function erlJson(v) {
  if (v === null) return 'null';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'string') return erlString(v);
  if (Array.isArray(v)) return `[${v.map(erlJson).join(', ')}]`;
  return `#{${Object.entries(v).map(([k, x]) => `${erlString(k)} => ${erlJson(x)}`).join(', ')}}`;
}

function erlStateKey(ctx, name) {
  // Three disjoint user namespaces: bare → b_, @ → a_, # → h_.
  // Codegen-internal names use the __ prefix and bypass this function.
  let prefix, bare;
  if (typeof name === 'string' && name.startsWith('@')) {
    prefix = 'a_'; bare = name.slice(1);
  } else if (typeof name === 'string' && name.startsWith('#')) {
    prefix = 'h_'; bare = name.slice(1);
  } else {
    prefix = 'b_'; bare = name;
  }
  // A writer's name (`f! () => (Integer) = …`): an atom holds no `!`, and no Brevity name ends `@`.
  if (typeof bare === 'string') bare = bare.replace(/!/g, '@');
  if (!ctx.childStatePrefix) return `state_${prefix}${bare}`;
  if (ctx.childConstructorParams && ctx.childConstructorParams.has(name)) return `state_${prefix}${bare}`;
  return `state_${ctx.childStatePrefix}_${prefix}${bare}`;
}

// An op carrying a payload, in canonical wire shape: no args is the bare
// selector, one value \`[p, Sel]\`, otherwise \`[[p…], Sel]\` with any named slots in a
// trailing map: \`[[p…, #{k => v}], Sel]\`, named only \`[[#{k => v}], Sel]\`.
function erlOpExpr(vals, fields, method) {
  if (vals.length === 0 && !fields) return method;
  // The arg tuple is always a list (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md).
  return `[[${[...vals, ...(fields ? [`#{${fields}}`] : [])].join(', ')}], ${method}]`;
}

// An actor's own label as the key it dispatches on: its wire name (`@a` is
// `a`, `a` is `~a`), and for a cell or class arm (`set@val`, `new@Box`) the
// intrinsic and the token of `to` it answers for: `{<<"$set">>, <<"val">>}`.
function erlOp(name) {
  const arm = intrinsicArm(name);
  if (arm) return `{${erlString(arm.op)}, ${erlString(arm.target)}}`;
  return erlString(wireLabel(name));
}

// The op an ex names for one of an actor's labels: an intrinsic arm by its
// intrinsic alone (`set@val` is `$set`).
function erlExKey(name) {
  const arm = intrinsicArm(name);
  return erlString(arm ? arm.op : wireLabel(name));
}

// The name/arity of every function an Erlang source text defines: the heads that
// start a line, with commas counted at the head's top level.
function erlFunctions(text) {
  const found = [];
  const head = /^([a-z][a-zA-Z0-9_]*)\(/gm;
  let m;
  while ((m = head.exec(text))) {
    let depth = 1, arity = 0, any = false;
    let i = head.lastIndex;
    for (; depth > 0; i++) {
      const c = text[i];
      if (c === '$') { i += text[i + 1] === '\\' ? 2 : 1; any = true; continue; }
      if (c === '"') { while (text[++i] !== '"') if (text[i] === '\\') i++; any = true; continue; }
      if (c === '(' || c === '[' || c === '{' || (c === '<' && text[i + 1] === '<')) { if (c === '<') i++; depth++; any = true; continue; }
      if (c === ')' || c === ']' || c === '}' || (c === '>' && text[i + 1] === '>')) { if (c === '>') i++; depth--; continue; }
      if (c === ',' && depth === 1) arity++;
      else if (!/\s/.test(c)) any = true;
    }
    const fn = `${m[1]}/${any ? arity + 1 : 0}`;
    if (!found.includes(fn)) found.push(fn);
  }
  return found;
}

const RUNTIME_FUNCTIONS = erlFunctions(RUNTIME);

// The shared runtime as a module of its own, and the import each generated module
// makes of it.
const RUNTIME_MODULE = `-module(brevity_rt).
-export([${RUNTIME_FUNCTIONS.join(', ')}]).
${RUNTIME}`;
const RUNTIME_IMPORT = `-import(brevity_rt, [${RUNTIME_FUNCTIONS.join(', ')}]).`;

// What brevity_rt calls back in an actor's module: each generated module exports these.
const RUNTIME_CALLBACKS = ['bv_lambda_arm_/2', 'bv_rooted_pid_/1', 'bv_type_name/1', 'bv_type_fields/1', 'bv_type_tys/1', 'bv_type_dflt/1', 'bv_forward_ty_/2', 'bv_class_site/1', 'bv_source_key/1', 'bv_read_/2', 'bv_run_as_/3', 'bv_unwire_reply/2', 'bv_unwire_payload/2', 'dispatch/1', 'bv_block_info_/1', 'bv_block_base_class_/1', 'bv_block_remote_/1', 'bv_wire_in_/6', 'bv_block_instance_/1', 'bv_inherited_ty_/2', 'bv_fn_ty_/2', 'bv_inherited_owner_/2', 'bv_cell_ty_/2', 'bv_use_sub_reply_/1'];

export { RUNTIME_CALLBACKS, RUNTIME_MODULE, RUNTIME_IMPORT, RESERVED_ERL_VARS, erlVarName, erlString, erlFloat, erlJson, erlStateKey, erlOpExpr, erlOp, erlExKey };
