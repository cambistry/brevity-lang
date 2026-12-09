---
created: 2026-12-08
---
# Rust: a destructure of a call on a cell-held instance goes out on the wire

From the review of `erlang-and-rust-a-destructure-of-an-instance-s-mixed-reply-miscounts`. On
`main` before it too.

```brevity
Box = *(n Integer) -> {
  @get = () -> n
  @both = () -> { return n, "box" }
  @named = () -> { return count: n }
  @mixed = () -> { return n, label: "box" }
}
bx *Box = Box(3)
@positional = {
  n, l = bx.both()
  return "#{n} #{l}"
}
@named = {
  :count = bx.named()
  return count
}
@mixed = {
  n, :label = bx.mixed()
  return "#{n} #{label}"
}
@plain = {
  v Integer = bx.get()
  return v
}
```

js and erlang reply each (`'3 box'`, `3`, `'3 box'`, `3`). Rust replies only `@plain`: for the
three destructures the call goes out as a message (`op: mixed, to: box/1, from: :go`) and the
handler never replies. A cell holding an instance is a path neither of rust's destructure emitters
takes (`genRustDestructureAssignBody` in a body, `bindReplyPattern` for one held at file level,
src/codegen/rust/statements.js): it's sent as a remote's is.

Tests: the four above, every target, beside `__tests__/destructure/slot_types.test.js`.
