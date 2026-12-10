---
created: 2026-12-09
---
# Erlang: a lambda local reading an instance's field replies null

Found by `the-reply-shape-matrix-builds-through-each-target-s-compiler` (2026-12-09), which builds and runs each reply shape on every target and waits on this. On `main` 0488280b.

```brevity
Box = *(n Integer, @label: Text) -> {
  @count *Integer = 0
}
b = Box(1, label: "y")
@pub = {
  w = () -> b.label
  return w()
}
@cell = {
  w = () -> { return b.count }
  return w()
}
```

Erlang replies `null` for both (js: `"y"` and `0`), braced and not, bare and bound. Read in the
function itself (`return b.label`), it's right: only through the lambda. A test on every target.
