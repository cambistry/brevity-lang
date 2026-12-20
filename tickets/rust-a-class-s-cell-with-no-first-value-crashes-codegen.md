---
created: 2026-12-19
---
# Rust: a class's cell with no first value crashes codegen

Follow-up of `a-cell-with-no-first-value-after-another-line-isn-t-declared` (accepted
2026-12-19), which declares `n *Integer` wherever it stands, in a file's body and (its claim) a
class's. The class case has no test, and on rust it crashes codegen, on `main` too, even as the
class's first line:

```brevity
Bx = *() -> {
  n *Integer
  @set! = (k Integer) -> { n <- k }
  @get = { return n }
}
b = Bx()
@go! = {
  b.set!(4)
  return b.get()
}
```

Rust: "Cannot read properties of null (reading '_precomputed')". js and erlang compile.

## Want

- `go!` replies `4` on every target, with a runtime test; also with `@a` before the cell in the
  class.
