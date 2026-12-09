---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-destructure-of-a-call-on-a-cell-held-instance-goes-out-on-the-wire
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

## Done

- Rust (`genRustDestructureAssignBody`, src/codegen/rust/statements.js): a name's receiver class
  came only from `selfSpawnedRefs` (locals a construction binds). A cell holding an instance (or a
  pointer, an `over` loop's element) is read through `heldInstance` (now exported from
  src/codegen/rust/expressions.js), as the expression path reads it, and dispatched to the
  instance. The file-level path (`bindReplyPattern`) already worked once this did.
- Erlang, found probing a class's function destructuring a call on its own cell
  (`inner *Box = Box(5)` in `Holder`): `heldInstance` (src/codegen/erlang/expressions.js) took a
  name or a call, not a cell's read, so the destructure sent with `to: null`.
- `destructure/held_instance_calls.test.js`, every target: positional, named, mixed and a plain
  bind; at file level, in a branch, in a class's function of its own cell.
