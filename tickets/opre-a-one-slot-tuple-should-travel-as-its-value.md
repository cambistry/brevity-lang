---
created: 2026-12-09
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
