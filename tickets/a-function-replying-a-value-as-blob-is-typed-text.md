---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-replying-a-value-as-blob-is-typed-text
---
# A function replying a value `as Blob` is typed Text

Found working `rust-a-concat-of-two-calls-on-an-actor-doesn-t-build` (2026-12-19), on `main`
(a87d98fb).

```brevity
@Box = *{ @bytes = { return "ab" as Blob } }
@blob = {
  b = @Box()
  x Blob = b.bytes() + b.bytes()
  return x
}
```

The typing pass gives the call `b.bytes()` the type `Text`, so the `+` passes the check and
`x Blob` takes a Text. With the reply bound first (`y Blob = "ab" as Blob; return y`) the call is a
Blob, and the same `+` is refused: `'+' adds numbers, or joins two Texts or two Lists, got a Blob
and a Blob`. Rust's codegen reads the call as Text too (`bv_as(…, "Text")`), and doesn't build.

## Want

- A function's reply `v as Blob` is a Blob, wherever it's read: the program above is refused as
  the bound form is, on every target.

## Done

- `src/typing.js` `reply()`: a reply field's `v as T` (its `typeEnc`, which `lowerAs` turns into an
  `AsExpr` only after typing) gives the reply a `T`, as a function's last line `v as T` already
  did. `Tuple` (dropped for a scalar by `lowerField`), spread and self fields keep their value's
  type; a declared return still wins.
- `__tests__/core_types/blob_reply.test.js`: an actor's function, an expression body, a local
  function, the call as the reply, an untyped bind, a named field and a file-level handler, run on
  every target; `+` of two replies, a named field `+` Text and a Text bind refused.

### Probed

Compiled on js, erlang and rust (the same on all three unless noted); main is `bc61bdc3`.

| Shape | main | branch |
|---|---|---|
| actor's function, `b.bytes() + b.bytes()` | compiles (rust doesn't build) | refused: Blob and a Blob |
| expression body `() -> "abc" as Blob`, `+` | compiles | refused |
| local function, `+` | compiles | refused |
| lambda `f = () -> "ab" as Blob`, `f() + "x"` | compiles | refused: Blob and a Text |
| guard `if (c) { return "a" as Blob }` and tail, `+ "x"` | compiles | refused |
| named field `(data: "ab" as Blob, n: 1)`, `data + "x"` | compiles | refused |
| untyped bind `x = b.bytes()`, `Blob.size(x)` | refused: takes a Blob, got a Text | compiles, runs: 2 (every target) |
| named field, `Blob.size(data) + n` | refused | compiles, runs: 6 (every target) |
| file-level handler `Blob.size(@six())` | refused | compiles, runs: 6 (every target) |
| `x Blob = b.bytes()`, `Blob.size(x)` | compiles | compiles, runs: 2 (every target) |
| `t Text = b.bytes()` | refused | refused (same error) |
| a Blob reply as a positional or named `Text` arg | refused | refused (same error) |
| `("ab" as Blob) as Text`, `+ "x"` | compiles | compiles |

Not probed: a reply typed `as` a term or a tuple shape (the `isShape` path), a reply in a class's
constructor.
