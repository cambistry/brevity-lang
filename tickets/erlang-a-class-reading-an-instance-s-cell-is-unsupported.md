---
created: 2026-12-09
---
# Erlang: a class's function reading an instance's cell is unsupported

Found by `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target`, which it blocks. On
`main`, erlang:

```brevity
Box = *(n Integer, @label: Text) -> {
  @count *Integer = 0
}
K = *{
  b = Box(1, label: "y")
  @f = { return b.count }       \ a cell of the instance
  @g = { return b.label }       \ its published constructor param
}
```

"Unsupported DotAccessExpr on Identifier in erlang target", every reply form (bare, named, the
whole value, bound, typed). js and rust compile; at file level erlang compiles it too
(`instance_replies.test.js`). Expected: each replies as at file level (`0`, `"y"`).

Tests: runtime, every target, in a class's function.
