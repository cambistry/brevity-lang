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

## Blocked

Waits on `a-cell-with-no-first-value-after-another-line-isn-t-declared` landing (Accepted, not on
`main`): without it, `n *Integer` after another line in a class (`@a = { return 1 }` first) is
`'n' is not defined`, so the Want's second case can't compile.

Done (`t/<slug>`, WIP commit): rust's class init (`genRustChildInit`, src/codegen/rust/handlers.js)
skips a cell declared with no value, as the file's init does. `__tests__/classes/cell_with_no_first_value.test.js`
holds both cases; the first (`Bx`, the cell first in the class) passes on js, erlang, rust and
browser when run alone.
Next: once it lands, rebase onto `main`, run the test on every target, self-review, ready.
