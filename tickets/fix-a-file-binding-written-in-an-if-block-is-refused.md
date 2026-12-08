---
created: 2026-12-07
---
# Fix: a file binding written in an `if` block should compile

A write to a `File[T]` binding compiles at a function's top level and is refused inside an `if`
block: "Cannot set 'flags' — only '*Type' variables support '<-'".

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

Met in `kanban/bv/model/claims.bv` (`reflagged!`, worked around with an early return) on
`t/be-able-to-retitle-a-ticket-file`.
