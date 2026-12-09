---
created: 2026-12-08
---
# A positional-only destructure of an instance's mixed reply

Follow-up of `erlang-and-rust-a-destructure-of-an-instance-s-mixed-reply-miscounts`. On erlang
and rust an instance's reply comes back untagged; a destructure reads its last value as the named
part only when its pattern takes a named item. One taking positionals only reads the named part as
a positional:

```brevity
Box = *(n Integer) -> {
  @mixed = () -> { return n, label: "box" }
}
@sole = {
  b = Box(1)
  (n) = b.mixed()      \ erlang and rust: "takes one positional value, and got 2" (expected)
  return :n
}
```

Want: the split by the reply's static shape (the class's method, `classMethods`), not by the
pattern, on erlang and rust. Tests on every target, beside `slot_types.test.js`.

## From review of `erlang-and-rust-a-destructure-of-an-instance-s-mixed-reply-miscounts` (2026-12-08)

Erlang finds the instance's call by matching the generated code's text
(`/^bv_object_pack\((bv_child_call_\(.*)\)$/`, `genDestructureAssign`,
src/codegen/erlang/statements.js): a change to how that call is emitted turns the fix off
silently. While here, mark the call where it's generated and read the mark.
