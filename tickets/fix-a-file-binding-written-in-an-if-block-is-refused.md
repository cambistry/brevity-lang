---
created: 2026-12-07
---
# Fix: a file binding written in an `if` block is refused

Problem: a write to a `File[T]` binding compiles at a function's top level and is refused inside an
`if` block: "Cannot set 'flags' — only '*Type' variables support '<-'".

```
use File
type Flags(Text)
flags = File[Flags]("./blocked")
@set! = (t Text) -> {
  if t != "" {
    flags <- Flags(t)
  }
}
```

Expect: it compiles in an `if` block too.

Met in `kanban/bv/model/claims.bv` (`reflagged!`, worked around with an early return) on
`t/be-able-to-retitle-a-ticket-file`.

## Fixed by

`a-form-is-refused-in-one-place-and-taken-in-another` (2026-12-29), on `t/every-name-and-call-has-its-type`:
one check, by the write's binding, for every block; `__tests__/services/file.fs.test.js` writes a File in an
`if` block.
