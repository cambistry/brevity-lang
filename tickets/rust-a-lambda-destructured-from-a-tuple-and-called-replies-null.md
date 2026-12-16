---
created: 2026-12-16
---
# Rust: a lambda destructured from a tuple and called replies null

Found probing `overloads-are-tuples-a-the-paren-syntax`; `main` (fd4bbbbf) has it too.

```brevity
@three = (n Integer) -> {
  t = (() -> 1, 2)
  a, b = t
  return a() + b
}
```

js and erlang reply `re: 3, ty: 'Integer'`; rust replies `ex: { three: 'as Integer: got null' }`.

Wanted: `re: 3, ty: 'Integer'` on rust, a runtime test on every target.
