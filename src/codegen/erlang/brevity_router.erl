-module(brevity_router).
-export([main/0]).

%% ── Router: manages actor instances inside a single Erlang VM ──────────────
%%
%% Protocol (JSON lines on stdin/stdout):
%%
%%   Commands (JS -> stdin):
%%     {"cmd":"load","mod":"brevity_actor_1","dir":"/path/to/comp1"}
%%     {"cmd":"load_beam","mod":"bv_x","file":"/path/to/build.beam"}
%%     {"cmd":"compile","mod":"brevity_actor_1","file":"/path/to/comp1/brevity_actor_1.erl"}
%%     {"cmd":"spawn","id":"a1","mod":"brevity_actor_1","args":[1,"x"]}
%%     {"cmd":"msg","id":"a1","line":"{...json...}"}
%%     {"cmd":"stop","id":"a1"}
%%
%%   Events (stdout -> JS):
%%     {"ev":"loaded","mod":"brevity_actor_1"}
%%     {"ev":"compile_error","mod":"brevity_actor_1","errors":"file:line: message\n…"}
%%     {"ev":"spawned","id":"a1"}
%%     {"ev":"out","id":"a1","data":{raw json line}}
%%     {"ev":"ready","id":"a1"}

main() ->
    process_flag(trap_exit, true),
    Router = self(),
    %% Separate process reads stdin and forwards lines as messages.
    %% This lets the router handle both stdin commands and {emit,...}
    %% from group leaders without deadlocking.
    spawn_link(fun() -> stdin_reader(Router) end),
    router_loop(#{}).

stdin_reader(Router) ->
    case io:get_line("") of
        eof -> Router ! eof;
        {error, _} -> Router ! eof;
        Line ->
            Bin = unicode:characters_to_binary(string:trim(Line)),
            case Bin of
                <<>> -> ok;
                _ -> Router ! {cmd, Bin}
            end,
            stdin_reader(Router)
    end.

router_loop(Instances) ->
    receive
        {cmd, Bin} ->
            Cmd = decode_cmd(Bin),
            Instances2 = handle_cmd(Cmd, Instances),
            router_loop(Instances2);
        {emit, IoList} ->
            io:put_chars(standard_io, IoList),
            router_loop(Instances);
        eof ->
            %% stdin closed — kill all instances and exit
            maps:foreach(fun(_Id, #{pid := Pid, gl := GL}) ->
                exit(Pid, kill),
                exit(GL, kill)
            end, Instances),
            ok;
        %% An actor that exits (a failed construction, a crash) is gone: say so, so
        %% whoever waits on it hears.
        {'EXIT', Pid, Reason} ->
            Why = json_escape(unicode:characters_to_binary(io_lib:format("~0p", [Reason]))),
            maps:foreach(fun(Id, #{pid := P}) when P =:= Pid ->
                                 io:put_chars(standard_io, ["{\"ev\":\"exited\",\"id\":\"", Id, "\",\"reason\":\"", Why, "\"}\n"]);
                            (_, _) -> ok
                         end, Instances),
            router_loop(Instances)
    end.

%% ── Command dispatch ───────────────────────────────────────────────────────

handle_cmd(#{<<"cmd">> := <<"load">>, <<"mod">> := ModBin, <<"dir">> := DirBin}, Instances) ->
    Dir = binary_to_list(DirBin),
    Mod = binary_to_atom(ModBin, utf8),
    code:add_patha(Dir),
    {module, Mod} = code:load_file(Mod),
    io:put_chars(standard_io, ["{\"ev\":\"loaded\",\"mod\":\"", ModBin, "\"}\n"]),
    Instances;

%% Load a module from its .beam, whatever the file's name (plover's `build.beam`).
handle_cmd(#{<<"cmd">> := <<"load_beam">>, <<"mod">> := ModBin, <<"file">> := FileBin}, Instances) ->
    Mod = binary_to_atom(ModBin, utf8),
    File = binary_to_list(FileBin),
    {ok, Beam} = file:read_file(File),
    code:purge(Mod),
    {module, Mod} = code:load_binary(Mod, File, Beam),
    io:put_chars(standard_io, ["{\"ev\":\"loaded\",\"mod\":\"", ModBin, "\"}\n"]),
    Instances;

%% Compile a module's source in this VM and load it, with no `erlc` process and
%% no .beam written. Tests don't need optimized code, so SSA optimization is off:
%% it is most of the compile's time. Nothing is printed: errors come back as an
%% event, so they never mix with the protocol on stdout.
handle_cmd(#{<<"cmd">> := <<"compile">>, <<"mod">> := ModBin, <<"file">> := FileBin}, Instances) ->
    Mod = binary_to_atom(ModBin, utf8),
    File = binary_to_list(FileBin),
    case compile:file(File, [binary, return_errors, no_ssa_opt]) of
        {ok, Mod, Beam} ->
            code:purge(Mod),
            {module, Mod} = code:load_binary(Mod, File, Beam),
            io:put_chars(standard_io, ["{\"ev\":\"loaded\",\"mod\":\"", ModBin, "\"}\n"]);
        {error, Errors, _Warnings} ->
            Text = unicode:characters_to_binary(format_errors(Errors)),
            io:put_chars(standard_io, ["{\"ev\":\"compile_error\",\"mod\":\"", ModBin,
                                       "\",\"errors\":\"", json_escape(Text), "\"}\n"])
    end,
    Instances;

handle_cmd(#{<<"cmd">> := <<"spawn">>, <<"id">> := Id, <<"mod">> := ModBin, <<"args">> := Args}, Instances) ->
    Mod = binary_to_atom(ModBin, utf8),
    Router = self(),
    GL = spawn_link(fun() -> group_leader_loop(Id, Router) end),
    Pid = spawn_link(fun() ->
        group_leader(GL, self()),
        Mod:start(Args)
    end),
    GL ! {set_actor, Pid},
    io:put_chars(standard_io, ["{\"ev\":\"spawned\",\"id\":\"", Id, "\"}\n"]),
    Instances#{Id => #{pid => Pid, gl => GL}};

handle_cmd(#{<<"cmd">> := <<"msg">>, <<"id">> := Id, <<"line">> := LineBin}, Instances) ->
    #{Id := #{gl := GL}} = Instances,
    GL ! {input_line, LineBin},
    Instances;

handle_cmd(#{<<"cmd">> := <<"stop">>, <<"id">> := Id}, Instances) ->
    case maps:find(Id, Instances) of
        {ok, #{pid := Pid, gl := GL}} ->
            unlink(Pid),
            unlink(GL),
            exit(Pid, kill),
            exit(GL, kill),
            maps:remove(Id, Instances);
        error -> Instances
    end.

%% ── Group leader: intercepts actor I/O ─────────────────────────────────────
%%
%% The actor process uses standard io:get_line/io:put_chars calls, or sends the
%% io protocol's get_line request itself so it can do other things while it waits.
%% This group leader:
%%   - Feeds input lines from {input_line, Bin} messages
%%   - Captures output and emits {"ev":"out",...} events, a read pending or not
%%   - Emits {"ev":"ready",...} when the actor requests more input

group_leader_loop(Id, Router) ->
    receive
        {set_actor, _Pid} -> ok
    end,
    gl_loop(Id, Router, queue:new(), queue:new()).

%% Readers are the get_line requests waiting on input ({From, Ref}), oldest first.
gl_loop(Id, Router, InputQ, Readers) ->
    receive
        %% Input line queued from router
        {input_line, LineBin} ->
            case queue:out(Readers) of
                {{value, {From, Ref}}, Readers2} ->
                    gl_reply_line(From, Ref, LineBin),
                    gl_loop(Id, Router, InputQ, Readers2);
                {empty, _} ->
                    gl_loop(Id, Router, queue:in(LineBin, InputQ), Readers)
            end;

        %% io:put_chars request from actor
        {io_request, From, Ref, {put_chars, Enc, Chars}} ->
            Data = case Enc of
                unicode -> unicode:characters_to_binary(Chars);
                _ -> iolist_to_binary(Chars)
            end,
            gl_emit_out(Id, Router, Data),
            From ! {io_reply, Ref, ok},
            gl_loop(Id, Router, InputQ, Readers);

        %% io:put_chars without encoding
        {io_request, From, Ref, {put_chars, Chars}} ->
            gl_emit_out(Id, Router, iolist_to_binary(Chars)),
            From ! {io_reply, Ref, ok},
            gl_loop(Id, Router, InputQ, Readers);

        %% io:get_line request from actor
        {io_request, From, Ref, {get_line, _Enc, _Prompt}} ->
            gl_get_line(Id, Router, InputQ, Readers, From, Ref);

        %% io:get_line (without encoding)
        {io_request, From, Ref, {get_line, _Prompt}} ->
            gl_get_line(Id, Router, InputQ, Readers, From, Ref);

        %% Catch-all for other io_requests (e.g. getopts, setopts)
        {io_request, From, Ref, _Request} ->
            From ! {io_reply, Ref, {error, enotsup}},
            gl_loop(Id, Router, InputQ, Readers);

        %% Handle actor process exit
        {'EXIT', _Pid, _Reason} ->
            [RFrom ! {io_reply, RRef, eof} || {RFrom, RRef} <- queue:to_list(Readers)],
            ok
    end.

%% Signal that previous message processing is complete, then answer the read from
%% the queue, or keep it until a line comes.
gl_get_line(Id, Router, InputQ, Readers, From, Ref) ->
    Router ! {emit, ["{\"ev\":\"ready\",\"id\":\"", Id, "\"}\n"]},
    case queue:out(InputQ) of
        {{value, LineBin}, InputQ2} ->
            gl_reply_line(From, Ref, LineBin),
            gl_loop(Id, Router, InputQ2, Readers);
        {empty, _} ->
            gl_loop(Id, Router, InputQ, queue:in({From, Ref}, Readers))
    end.

gl_reply_line(From, Ref, LineBin) ->
    From ! {io_reply, Ref, unicode:characters_to_list(<<LineBin/binary, "\n">>)}.

gl_emit_out(Id, Router, Data) ->
    %% Strip trailing newline if present (the actor adds \n)
    case strip_newline(Data) of
        <<>> -> ok;
        Trimmed -> Router ! {emit, ["{\"ev\":\"out\",\"id\":\"", Id, "\",\"data\":", Trimmed, "}\n"]}
    end.

strip_newline(<<>>) -> <<>>;
strip_newline(Data) ->
    Sz = byte_size(Data) - 1,
    case Data of
        <<Pre:Sz/binary, $\n>> -> Pre;
        _ -> Data
    end.

%% Compile errors as `erlc` prints them: `file:line:col: message`, one a line.
format_errors(Errors) ->
    [[File, ":", format_loc(Loc), ": ", Mod:format_error(Desc), "\n"]
     || {File, Es} <- Errors, {Loc, Mod, Desc} <- Es].

format_loc({Line, Col}) -> [integer_to_list(Line), ":", integer_to_list(Col)];
format_loc(Line) when is_integer(Line) -> integer_to_list(Line);
format_loc(_) -> "?".

%% A binary as the body of a JSON string.
json_escape(Bin) ->
    << <<(json_escape_char(C))/binary>> || <<C/utf8>> <= Bin >>.

json_escape_char($") -> <<"\\\"">>;
json_escape_char($\\) -> <<"\\\\">>;
json_escape_char($\n) -> <<"\\n">>;
json_escape_char($\t) -> <<"\\t">>;
json_escape_char(C) when C < 32 -> list_to_binary(io_lib:format("\\u~4.16.0b", [C]));
json_escape_char(C) -> <<C/utf8>>.

%% ── Minimal JSON command decoder ───────────────────────────────────────────
%% Only needs to handle the router command format (flat objects with string/list values).

decode_cmd(Bin) ->
    {Obj, _} = decode_value(skip_ws(Bin)),
    Obj.

decode_value(<<${, Rest/binary>>) -> decode_object(skip_ws(Rest), #{});
decode_value(<<$[, Rest/binary>>) -> decode_array(skip_ws(Rest), []);
decode_value(<<$", _/binary>> = Bin) -> decode_string(Bin);
decode_value(<<"true", Rest/binary>>) -> {true, Rest};
decode_value(<<"false", Rest/binary>>) -> {false, Rest};
decode_value(<<"null", Rest/binary>>) -> {null, Rest};
decode_value(Bin) -> decode_number(Bin).

decode_object(<<$}, Rest/binary>>, Acc) -> {Acc, Rest};
decode_object(Bin, Acc) ->
    {Key, R1} = decode_string(Bin),
    <<$:, R2/binary>> = skip_ws(R1),
    {Val, R3} = decode_value(skip_ws(R2)),
    R4 = skip_ws(R3),
    case R4 of
        <<$,, R5/binary>> -> decode_object(skip_ws(R5), Acc#{Key => Val});
        <<$}, R5/binary>> -> {Acc#{Key => Val}, R5}
    end.

decode_array(<<$], Rest/binary>>, Acc) -> {lists:reverse(Acc), Rest};
decode_array(Bin, Acc) ->
    {Val, R1} = decode_value(skip_ws(Bin)),
    R2 = skip_ws(R1),
    case R2 of
        <<$,, R3/binary>> -> decode_array(skip_ws(R3), [Val | Acc]);
        <<$], R3/binary>> -> {lists:reverse([Val | Acc]), R3}
    end.

decode_string(<<$", Rest/binary>>) -> decode_string_body(Rest, []).

decode_string_body(<<$", Rest/binary>>, Acc) ->
    {iolist_to_binary(lists:reverse(Acc)), Rest};
decode_string_body(<<$\\, $", Rest/binary>>, Acc) ->
    decode_string_body(Rest, [$" | Acc]);
decode_string_body(<<$\\, $\\, Rest/binary>>, Acc) ->
    decode_string_body(Rest, [$\\ | Acc]);
decode_string_body(<<$\\, $/, Rest/binary>>, Acc) ->
    decode_string_body(Rest, [$/ | Acc]);
decode_string_body(<<$\\, $n, Rest/binary>>, Acc) ->
    decode_string_body(Rest, [$\n | Acc]);
decode_string_body(<<$\\, $t, Rest/binary>>, Acc) ->
    decode_string_body(Rest, [$\t | Acc]);
decode_string_body(<<$\\, $r, Rest/binary>>, Acc) ->
    decode_string_body(Rest, [$\r | Acc]);
decode_string_body(<<$\\, $u, A, B, C, D, Rest/binary>>, Acc) ->
    CP = list_to_integer([A, B, C, D], 16),
    decode_string_body(Rest, [<<CP/utf8>> | Acc]);
decode_string_body(<<C, Rest/binary>>, Acc) ->
    decode_string_body(Rest, [C | Acc]).

decode_number(Bin) -> decode_number(Bin, []).
decode_number(<<C, Rest/binary>>, Acc) when C >= $0, C =< $9; C =:= $-; C =:= $.; C =:= $e; C =:= $E; C =:= $+ ->
    decode_number(Rest, [C | Acc]);
decode_number(Rest, Acc) ->
    Str = lists:reverse(Acc),
    Num = case lists:member($., Str) orelse lists:member($e, Str) orelse lists:member($E, Str) of
        true -> list_to_float(Str);
        false -> list_to_integer(Str)
    end,
    {Num, Rest}.

skip_ws(<<$\s, Rest/binary>>) -> skip_ws(Rest);
skip_ws(<<$\t, Rest/binary>>) -> skip_ws(Rest);
skip_ws(<<$\n, Rest/binary>>) -> skip_ws(Rest);
skip_ws(<<$\r, Rest/binary>>) -> skip_ws(Rest);
skip_ws(Bin) -> Bin.
