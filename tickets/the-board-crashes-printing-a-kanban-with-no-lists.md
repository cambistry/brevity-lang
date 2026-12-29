---
created: 2026-12-15
---
# Fix: the board crashes printing a `.kanban` with no lists

Found working `a-condition-refuses-a-nullable-boolean`.

Problem: `opre run kanban/bv --print active` in a checkout whose `.kanban` is missing (the board
makes `lists/` and `tickets/`, both empty) crashes, on `main` as on the branch: `opre: undefined`,
then an unhandled rejection. The first fault:

```
model/lists.bv ~Lines__lines: as Lines: got :Lines
  message op [[{"0": null, "__type": ":Lines"}], "~Lines__lines"]
```

A missing columns file read as a `Lines` of `null`, refused by its own `as`.

Expect: an empty board prints its columns, each with no cards, or says there's no board here; never
a crash.
