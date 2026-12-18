---
created: 2026-12-17
---
# js: a lambda held in a cell, called, errors

```brevity
c *(Integer) -> (Text) = (n Integer) -> "a"
@fileLambda = (n Integer) -> c(n)
@bodyLambda = (n Integer) -> {
  d *(Integer) -> (Text) = (m Integer) -> "b"
  return d(n)
}
```

| Op | js | erlang | rust |
|---|---|---|---|
| `fileLambda: 0` | `ex: { fileLambda: 'error' }` | `a` (`Text`) | `a` (`Text`) |
| `bodyLambda: 0` | `ex: { bodyLambda: 'error' }` | `b` (`Text`) | `b` (`Text`) |

The same on `main` (99522e26) for js; erlang and rust there don't build (fixed by
`overloads-are-tuples-b-the-semantics`). The file's cell gets the bare address `this.#b_c =
"#<:@0>"`, with no arm behind it; a group held in a cell gets a callable `_bvFn(…, "#<:@0>", …)`
and answers. `&g` of a named function held in a cell answers on all three.

Want: both answer on every target, with a runtime test.
