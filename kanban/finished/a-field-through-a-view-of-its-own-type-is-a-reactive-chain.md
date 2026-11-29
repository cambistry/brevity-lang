---
created: 2026-11-28
---
# A field through a view of its own type should be a reactive chain, written with `<-`

From `element-writes-derive-from-a-view-s-get-and-put` (decided 2026-11-28). Builds on
`a-set-clause-gives-a-type-s-view-a-put`. Design: `notes/type-views-get-and-put-2026-11-28.md`,
"On a cell".

```brevity
type TicketMeta(status: Text?, created: Text?)
type TicketFile(Text) {
  front_matter = (doc TicketFile) -> TicketMeta
  set front_matter = (doc TicketFile, fm TicketMeta) -> TicketFile
}
md *TicketFile = TicketFile("…")
md.front_matter.status <- "done"     // get, replace the field, put, write md
```

Want: `front_matter` is its own type, and `md.front_matter.status` is a chain on the cell: a
read of it follows `md`, and `<-` on it writes back through each view's put. No `update`
needed. A put that fails fails the whole write.

Open: what `<-` on a dot chain means in general
(`investigate-dot-chains-on-a-cell-derive-a-live-cell`).

## Decisions (2026-11-29)

Design: `notes/type-view-chains-2026-11-29.md`.

- **`<-` needs a `set` on the part it writes**, a field included. `!` comes free on every part
  of a cell's value, one name included: its `set`, else a function of the type that takes and
  gives it, else, for a named field, the field replaced. Takes in
  `a-named-field-has-an-automatic-bang-on-a-cell`.
- **A part in the middle is put back** by its `set`: a view needs one; a named field without
  one is replaced.
- **A value has no `!`.**
- **"Follows `md`"**: each read goes through the cell's current value. A subscription to a chain
  stays with `investigate-dot-chains-on-a-cell-derive-a-live-cell` (one view isn't
  subscribable either).

## Done (2026-11-29)

- Parser: `x.a.b <- …` is a field set with a path.
- `src/type_namespaces.js`: a chain read lowers each view on the way to its get; `<-` and `!`
  on a chain (and `!` on one named field) read each part into a typed local, then put back from
  the last part up, and write the cell once. Errors: `<-` with no `set`; a view in the middle
  with no `set`; a `set` in the middle taking more than the part; `!` with no `set` on a view
  whose function doesn't take and give it; a name that's no view or named field; a part of no
  declared type; a field replaced in a type with positional fields; a chain on a value; `!`
  not as a statement; `<|`.
- `f().field` reads the reply as the type its function gives (`src/as_check.js`,
  `src/call_types.js`), on every target; a braced body's tail value types the function
  (`withTailReply`, `src/return_shapes.js`). Erlang and Rust read a field off a call's result
  and off a typed field; Rust takes a nested field read as a Value.
- Tests: `__tests__/types/view_chains.test.js`; a call's result in
  `__tests__/types/type_field_access.test.js`.
