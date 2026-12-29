---
created: 2026-12-28
---
# Fix: a tuple cell's spread return fails on every target

Problem: a file-level tuple held as a cell, replied by its spread:

```brevity
two = () -> { return 3, a: "c" }
...pair = two()
@pairOf = { return ...pair }
@pairWhole = { pair }
```

`pairWhole` replies `re: [3, { a: "c" }], ty: ["Integer", { a: "Text" }]` on every target, which is
right. `pairOf` fails:

| Target | `main` (d7a46365f) |
|---|---|
| js | `ex: { pairOf: "error" }` |
| erlang | doesn't build: `variable 'Pair' is unbound` |
| rust | doesn't build: ``cannot find value `pair` in this scope`` |

The spread reads the cell as a local.

Expect: `pairOf` replies as `pairWhole` does, on every target.
notes/several-values-take-the-spread-2026-12-28.md makes `return ...t` the form for several values,
so `several-values-take-the-spread-and-the-pipe-spreads-a-tuple` meets this. Found probing
`the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag`.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `pairOf` replies `[3, { a: "c" }]`, typed, on js, erlang and rust. The suite has no step for this shape.
