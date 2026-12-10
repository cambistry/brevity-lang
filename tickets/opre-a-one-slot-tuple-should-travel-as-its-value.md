---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/opre-a-one-slot-tuple-should-travel-as-its-value
---
# Opre: a one-slot tuple should travel as its value

Design: `notes/opre-one-slot-tuple-2026-12-09.md` (on `main`, uncommitted when this was filed).

Today: a tuple of one positional value travels in brackets, and `ty` with it:

    op: [[123], "$set"]   ty: [["Integer"]]
    re: ["result"]        ty: ["Text"]

A declared type of one positional field travels as a one-item list. A `re` that isn't a list is
malformed (`_bv_new_reply_addr`, `src/codegen/javascript/runtime/wire.js`). A List in a union or
`Anything` slot is tagged by its elements' tags alone (`["Integer", "Text"]`).

Want: a tuple of one positional value and no named part is that value, wherever a tuple is
written (an op's args, a reply, a declared type's fields, a tuple in a tuple). The bracketed
form is invalid Opre, refused where it's met.

    op: [123, "$set"]     ty: ["Integer"]
    re: "result"          ty: "Text"
    re: [1, 2]            ty: ":Point"                        \ one Point
    re: [1, 2]            ty: ["Integer", "Integer"]          \ two values
    re: [1, 2]            ty: ["%t", "List", ["Integer"]]     \ one List
    re: "some\ntext"      ty: ":Lines"                        \ a type of one field

- Names-only stays `[{ k: v }]`; positionals with names stay `[a, { k: v }]`; `re: []` stays the
  reply of nothing, and `re: null` is one null.
- `ty` has its value's brackets: in `op`, one entry per arg tuple, the tag itself for a lone arg.
- `ty` says what an array is. A plain list of tags is a tuple's, so every List carries the List
  form, a List in a union or `Anything` slot included.
- On every target and runtime: JS, browser, Rust, Erlang, and the host's services (`opre/*.mjs`).
- `ty` stays on every message that has values; dropping scalar tags is
  `notes/opre-untagged-scalars-2026-12-09.md`, its own work.

Decide: a mixed List's element tag. Default: `["%t", "List", [["%or", "Integer", "Text"]]]`, the
element types present.

Find: whether `f((1, 2))` is a call of arity 2 in source today, as the note's syntax rule says. If
it isn't, that is its own ticket.

Pointers:

- A way in: unwrap as a message leaves and wrap as it arrives, each runtime keeping its lists
  inside. Erlang writes messages from about 50 `json_encode` sites, not one.
- Typed values to and from the wire: `_bv_to_wire`, `_bv_from_wire` (`runtime/wire.js`), and
  their Rust and Erlang counterparts (`bv_unwire_slot`, `bv_unwire_reply`).
- A List tagged per element: `_bvTyOf` (`src/codegen/javascript/preambles.js`), `bv_ty_of` (Rust,
  Erlang), and the matchers that accept it (`_matchTypes`, `tag_fits`, `type_member_of`).
- `op: ['Integer', '$as']` already sends a lone arg bare (`__tests__/types/type_coercion.test.js`).
- Tests: about 1,180 single-arg `op` literals and 3,600 single-value `re` literals in
  `__tests__`, each with its `ty`; the steps are literal, so a codemod fits. `docs/` and
  `LANGUAGE_OVERVIEW.md` show the wire too.

Done when: every target sends and accepts only the collapsed form, a bracketed one-slot tuple is
refused, and the full suite is green.

## Done

Each runtime keeps its tuples as lists and converts at its edges: `_bv_wire_out`/`_bv_wire_in`
(`runtime/wire.js`; the file actor's `create`, the browser host's routing, the opre host's
services and `.mjs` actors), Erlang's `bv_opre_out_`/`bv_opre_in_` (its writes all go through
`json_encode_wire`, its reads through `bv_take_message_`), Rust's `bv_opre_out` in the writer
thread and `bv_opre_in` in `bv_text_in_msg`. A bracketed one-slot arg is refused `bad_op`, a
bracketed one-slot reply as malformed. A type of one positional field travels as its field's
value. Every List carries `["%t", "List", [el]]`.

Decided (in `notes/opre-one-slot-tuple-2026-12-09.md`, "Decided in building it"):

- Mixed List: `["%t", "List", [["%or", "Integer", "Text"]]]`; an empty List's element is
  `Anything`. A List tag holding a union fits a param when each member does.
- `[]` is always the tuple of nothing, so one empty List stays bracketed: `re: [[]]`, and a
  one-field type holding one, `[[]]`. Arriving, `re: []` with a lone List tag is read as one empty
  List too.
- An untagged lone arg is bracketed by its value alone; the actor's `schema_required` applies.
  `$as`'s type travels bare.
- Service-document signatures (`re: ['Text']` in `document`) are schemas, left bracketed.

Found: `f((1, 2))` is a call of arity 1 today ("Got 1 positional"): filed
`a-tuple-alone-in-a-call-s-parens-is-its-args` (To Do). Also filed
`a-list-held-as-anything-replies-as-its-cells` (Exterminate): `v Anything = [1, "a"]` replies its
persistent cells on `main` too.

Tests: `__tests__/cam/one_slot_tuple.test.js` (lone arg and reply, bracketed refused, a List of
one, one-field types, the empty List), `cam/address_replies.test.js` (a bracketed reply
malformed); about 8,000 literals converted by codemod across `__tests__` and `kanban/bv/__tests__`.

### Probed

Branch at 0a6993d5 against `main` at 7af6640b, each message sent to one script. Compiled on js,
erlang and rust in both trees; run on js and erlang (rust's run is the suite's and the new test's:
a scratch tree has no cargo workspaces). js and erlang agree in every row, in both trees.

| Shape | main (js, erlang) | branch (js, erlang) |
|---|---|---|
| file handler, one value `() -> 5` | `re: [5]` | `re: 5, ty: 'Integer'` |
| named reply `(r: 5)` | `re: [{r: 5}]` | same |
| tuple reply `(1, "x")` | `re: [1, 'x']` | same |
| guard `if n > 0 { return n }`, lone arg `[4, 'guard']` | ex (js `as Integer: got null`, erlang `unhandled`) | `re: 4` |
| same, bracketed `[[4], 'guard']` | `re: [4]` | ex `bad_op` |
| a lambda's call as the reply | `re: [3]` | `re: 3` |
| an instance's reply forwarded (`b.get()`) | `re: [3]` | `re: 3` |
| `$new` with a lone arg / bracketed | ex / `re: ['#<:Box:2>']` | `re: '#<:Box:2>', ty: ':Box'` / ex `bad_op` |
| a built instance's function | `re: [3]` | `re: 3` |
| List reply `[1, 2]` | `re: [[1, 2]]` | `re: [1, 2], ty: List[Integer]` |
| empty List reply | `re: [[]]` | same |
| one-field type reply `Name("ann")` | `re: [['ann']]` | `re: 'ann', ty: ':Name'` |
| one-field type arg `['bo', 'echo']` / bracketed | ex `as Name: got Text` (erlang `unhandled`) / same | `re: 'bo'` / ex `bad_op` |
| two args `[[1, 2], 'two']` | `re: [3]` | `re: 3` |
| named arg `[[{k: 7}], 'nm']` | `re: [7]` | `re: 7` |

Not probed: rust's replies to the probe script (the suite and the new test cover rust); chains,
which aren't built.
