---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-object-cell-or-param-destructures-on-erlang-and-rust
---
# Fix: an Object cell or param destructures on erlang and rust

Blocks `a-destructure-at-file-level-binds-cells`. Fine on js; on erlang and rust a destructure
of an Object held in a cell, or given as a param, fails:

```brevity
f = (k Integer) -> { return k, n: k + 1 }
held Object = f(1)
g = (o Object) -> {
  a Integer, n: Integer = o
  return a + n
}
@direct = {
  a Integer, n: Integer = held
  return a + n
}
@viaParam = {
  m Object = f(1)
  v Integer = g(m)
  return v
}
```

- `@direct`, erlang: doesn't compile, `variable 'Held' is unbound` (the cell read as a local).
  rust: fails too.
- `@viaParam`, rust: the param holds the Object's wire form (a `Value`), and the destructure
  read it as a `BvObject`, which didn't compile. On t/a-destructure-at-file-level-binds-cells
  the destructure takes either (`BvObjectLike::bv_object`, statements.js), and it then fails
  at run time: `bv_as:'n': no field n to destructure`. The named field is lost between the
  Object's wire form as an arg and `BvObject::pack` of it.

Want: both destructure on js, erlang and rust, as a local Object does.
