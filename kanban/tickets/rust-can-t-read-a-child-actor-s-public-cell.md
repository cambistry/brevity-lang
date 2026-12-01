---
created: 2026-12-01
---
# Rust can't read a child actor's public cell

A typed read of a child's public cell compiles on js and erlang, and fails to compile on rust
with `Unsupported Rust DotAccessExpr on Identifier`. Seen on `main` (2026-12-01), for an
Integer cell and a List one:

```brevity
C = *{
  @val *Integer = 1
}
c = C()
@read = {
  v Integer = c.val
  return v
}
```

Want: the read works on rust as on the other targets, with a test on all three.
