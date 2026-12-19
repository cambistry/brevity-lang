---
created: 2026-12-19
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
