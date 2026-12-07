---
created: 2026-12-07
---
# A bare lambda mid-body is accepted and dropped

```brevity
c *Integer = 0
@f! = (n Integer) -> {
  { c <- n }
  return c
}
```

compiles: the `{ c <- n }` line parses as an `ImplicitReturn` of a `Function` value that is never
run or used. A lambda literal as a statement with its value unused should be a compile error
(`memory/compiler.md`, no silent acceptance). Whether `{ … }...` (a silent call of a lambda
literal) becomes a form is open in `notes/writes-are-one-way-2026-12-07.md`.
