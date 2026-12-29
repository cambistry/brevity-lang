---
created: 2026-12-28
---
# Fix: Rust: a set of several values on a file's held actor has no dispatch

Found in `codegen-s-refusals-are-the-front-end-s`'s probe.

Problem:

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

Expect: rust sends the set and replies `re: 7`, as js and erlang do. The class the set goes to is
the front end's to write (notes/codegen-decides-nothing-2026-12-22.md), as `className` is for a
pointer cell: written for every held actor's set, rust reads it.

## More of it (2026-12-28, that ticket's review)

With `Store` as above. Every cell but "right" is wrong today. The same on `main` and on the branch
but for rust's message:

| Shape | js | erlang | rust |
|---|---|---|---|
| a class's own held actor: `C = () -> *{ b = Store(0); @s! = { b <- 7, label: "x" } }` | right | right | compile error |
| a file's `b = Store(0)`, set from a class: `C = () -> *{ @s! = { b <- 7, label: "x" } }` | `ex: { go!: 'error' }` | generated code doesn't compile: `variable 'B' is unbound` | compile error |
| a local typed `Actor`: `s = Store(0); b Actor = s; b <- 7, label: "x"` | `ex: { go!: 'error' }` | the same | compile error |

## Closed (2026-12-29)

Merged into `a-set-on-a-held-actor-or-an-outer-cell-is-lost`.
