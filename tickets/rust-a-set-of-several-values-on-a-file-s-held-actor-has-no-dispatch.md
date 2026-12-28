---
created: 2026-12-28
---
# Rust: a set of several values on a file's held actor has no dispatch

Found in `codegen-s-refusals-are-the-front-end-s`'s probe.

```brevity
Store = (seed Integer) -> *{
  p *Integer = seed
  set = (val Integer, label: l Text) -> { p <- val }
  @pos = { return p }
}
b = Store(0)
@go! = {
  b <- 7, label: "x"
  return b.pos()
}
```

| | js | erlang | rust |
|---|---|---|---|
| `main` | `re: 7` | `re: 7` | compile error: `Cannot set 'b': it doesn't name an actor` |
| that ticket's branch | `re: 7` | `re: 7` | compile error: `internal: rust has no dispatch for a set on 'b'` |

`genRustActorSet` (src/codegen/rust/statements.js) sends a set by a flat child, an instance
(`spawnedClassOf`), or a pointer cell's `className`; a file's `b = Store(0)` is none of them. A
local's (`s = Store(0); s <- 2, label: "y"`) and a pointer cell's (`q *Store`) are sent.

The class the set goes to is the front end's to write (notes/codegen-decides-nothing-2026-12-22.md),
as `className` is for a pointer cell: written for every held actor's set, rust reads it.
