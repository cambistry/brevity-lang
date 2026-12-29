---
created: 2026-12-28
---
# Record in a note where each wire tag is one answer

Follow-up of `the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag` (accepted 2026-12-28).

Today: to give the targets one answer, that ticket chose the rules below, accepted in review. They
live only in that ticket's Decisions; design that outlasts a ticket goes in `notes/`.

Expect: a note in `notes/` records them. The rules, as chosen there:

1. **`$as` of a union** replies its value's tag (`Integer`, holding 1, for `Integer | Decimal`) on
   every target, not the union's text. A negated clause replies the type asked.
2. **A write to an enclosing actor's plain cell** (an OuterSet) carries its cell's declared tag. A
   union cell's is read off the value.
3. **An overload's cell** takes the overload's declared tag, the reply slot's, not a shape read
   off its value.
4. **A `()` tail** is the fixed tag `[]`, not read off the value.
5. **`use!`** replies its dependency, typed by it (`ty: './extra'`), as `use` does.
6. **A body ending on a bind or a write** has no tail tag: lowering ends every body with its
   `ImplicitReturn`, and reaching that path is an internal error.

Also there: where each tag lives on the tree (the ticket's "Where each tag lives" table, src/slot_tags.js).

## Work

- A dated note in `notes/` with these rules and their reasons, superseding nothing; the
  codegen-decides-nothing note's row 4 pointed at it.

Done when: the note is on `main`, and `the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag`'s
Decisions name it.
