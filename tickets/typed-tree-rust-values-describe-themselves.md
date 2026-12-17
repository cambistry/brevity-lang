---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/typed-tree-rust-values-describe-themselves
---
# Typed tree: rust values describe themselves, crossing in one place

Phase 3 of `notes/typed-tree-2026-12-09.md` (decisions 7 and 8) for rust, from
`notes/typed-tree-target-values-2026-12-15.md`. Filed by
`typed-tree-each-target-s-values-describe-themselves`.

Today a value held as a `serde_json::Value` is told by shape: Integer, Float and Decimal are each
a `Number` (a Decimal's trailing zeros stripped, `BvDecimal::to_value`; `bv_as_kind` calls a whole
Float an Integer, `bv_wire_own_ty` a Float); Text, Blob, an instance (`"box/N"`), an address and a
function value are each a `String` (`bv_wire_own` publishes any string shaped `box/N` as an actor);
a tuple has five `Value` forms (`%tuple`, `%arg`, `%re`, a cell's side tag, a splat); null fits
`List`. Read, not run: the js ticket's table (`typed-tree-js-values-describe-themselves`, js and erlang) is the
cases, run here.

Want:
- One value type inside the program, an enum of the kinds (`Int`, `Dec`, `Float`, `Text`, `Blob`,
  `Bool`, `Null`, `Actor`, `Fn`, `Term`, `Tuple`, `List`), its tag a function of its variant;
  `serde_json::Value` only at the two crossings. `bv_as_kind`, `bv_ty_of` and the native/`Value`
  conversions through the generated code (`toJsonValue`, `convertFromValue`, `bv_val`,
  `bv_to_bigint`) go, and the in-process envelopes with them.
- One conversion out (from reply, test `get`, publish and request alike: a request's Text escaped
  as a reply's is) and one in, numbers by their lexeme.

The largest of the typed-tree values work; may want splitting by kind once started. The js ticket's rows as
runtime tests on every target.

## Done

On `t/typed-tree-rust-values-describe-themselves`; design in
`notes/typed-tree-values-held-2026-12-15.md` (On rust).

- One value type in the program, its own `Value` enum (`src/codegen/rust/value.js`): `Null`,
  `Bool`, `Int`, `Dec`, `Float`, `String`, `Array`, `Object`, `Blob`, `Actor`, `Fn`, `Tuple`, its
  tag read off its variant; its own `json!`. `serde_json` only where a line is read
  (`bv_from_str`, `Value::from_wire`, a number by its lexeme) and written (`to_wire`).
- In: `bv_in_msg`, by the message's tags: Text unescaped, a Blob, an actor, a function value held
  as what they are; a sender-relative tag (`:C`) read under its sender where a reply arrives.
  Out: `bv_out_msg` in `Binding::send`, a request's Text escaped as a reply's. The per-site
  escapes (`bv_text_out`) are gone; a looped reply isn't left escaped.
- An actor held as `Actor` everywhere: an instance by its handle (`box/N`), `self`, `class`, a
  dependency, a `$new`'s actor. The shape guesses are gone: `bv_wire_own` (any String shaped
  `box/N`, so a Text `"box/1"` was published as the actor), its tags, the looped reply's and
  `await_response`'s `#<…>` tests, an untyped local's `as`, `bv_dyn`'s.
- A hop rewrites held addresses (`Value::map_addr`) and passes over a Text by its tag
  (`bv_under_held`, `bv_lift`). Erlang had the same gap, a Text holding `#<` rewritten by a
  class's hop, and sent a request's Text unescaped: its requests are escaped where they leave
  (`bv_reply_from_`, `bv_outer_post_`), and its lift passes over Text.
- A dependency's reply of its own types (`:Ticket`) has its Text read plain, under where the
  request went (rust `sent_to`, erlang `{bv_sent_to_, Id}`), as a subscription's publish
  already was. It came in escaped on both, on `main` too, which the unescaped requests above
  cancelled: the board's print showed it once requests were escaped.
- The in-process call and reply envelopes are held forms, never values or wire: `Value::Arg`,
  `Value::Re`, in place of `{"%arg", "%ty"}`, `{"%re", "%ty"}`.
- Tests: `values/values_describe_themselves` (an actor built here, a Text spelled as one),
  `cam/address_translation` (a request's Text through two hops), `cam/text_escape` (a request's
  Text), `types/type_wire_text` (a dependency's terms replied in a List), every target.

Follow-ups:
- `typed-tree-rust-typed-slots-hold-values` (To Do): this ticket's want that typed slots hold
  `Value` and `toJsonValue`, `convertFromValue`, `bv_val`, `bv_to_bigint` go. Split out (the
  ticket's "may want splitting"): it rewrites the backend's typed arithmetic and method tables,
  and the note leaves it open. `bv_as_kind` and `bv_ty_of` stay, as the variant's tag and a
  union member's.
- `js-a-tuple-of-a-text-through-anything-replies-bracketed` (To Do): found by the probe, js only,
  the same on `main`.
- `erlang-a-dependency-s-term-replied-is-refused-as-its-type` (To Do): found writing that test,
  erlang only, the same on `main`.
- `a-function-value-or-tuple-given-to-an-instance-s-anything-param` (To Do): found by the probe's
  deferred rows, rust and erlang, the same on `main`: an instance call's args aren't held as an
  own call's are.

### Probed

One script (`id = (x Anything) -> x` and a class `Box`), run on js, erlang and rust, `main`
(9bf06623) beside the branch. A reply is the same on both unless named.

| shape | js | erlang | rust |
|---|---|---|---|
| handler, positional: an actor `#<abc>` tagged `*` | same | same | same |
| handler, positional: a Text `\#<abc>` | same | same | same |
| handler, named: a Float | same | same | same |
| a typed name (`v Anything = a`) | same | same | same |
| an untyped bind through a function (`v = id(a)`), a Decimal | same | same | same |
| a guard (`if b { return id(2.50) }`) and the tail (`id(4e0)`) | same | same | same |
| a lambda, a Text holding `#<` | same | same | same |
| a class's function (`b.fwd(P(…))`) | same | same | same |
| an instance's `self` | same | same | same |
| an instance's Text holding `#<` | same | same | same |
| actors in a List (`[b, b]`) | same | same | same |
| a Text spelled as a handle (`id("box/1")`) after a `Box` is built | same | same | `main`: `#<:~Box:1>`, `:~Box`; branch: `box/1`, `Text` |
| a function value (`id(&g)`) | same | same | same |
| a Blob (`id(b)`) | same | same | same |
| a Tuple (`id((a: 1, b: "x"))`) | wrong on both (filed) | same | same |
| a function's whole value (`() -> id(3)`) | same | same | same |
| a request's Text (`Svc.note(t: "#<:x>")`) | same, escaped | `main` and branch first: unescaped; fixed: escaped | `main`: unescaped; branch: escaped |
| deferred (`b.put(x)...` into an instance's `Anything` cell, read back): a Text holding `#<` | same | same | same |
| deferred: the instance itself | same | same | same |
| deferred: a function value (`&g`) | same | wrong on both (filed) | wrong on both (filed) |
| deferred: a Tuple | wrong on both (filed) | same | wrong on both (filed) |
