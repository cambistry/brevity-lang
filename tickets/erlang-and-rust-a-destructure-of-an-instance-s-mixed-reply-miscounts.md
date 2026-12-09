---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-and-rust-a-destructure-of-an-instance-s-mixed-reply-miscounts
---
# Erlang and rust: a destructure of an instance's mixed reply miscounts its positionals

Found on `a-destructure-s-names-take-their-reply-slots-types`. On `main` too.

```brevity
Box = *(n Integer) -> {
  @both = () -> { return n, label: "box" }
}
@instance = {
  b = Box(1)
  n, :label = b.both()
  return :n, :label
}
```

js replies `re: [{ n: 1, label: 'box' }]`. Erlang and rust fail it:
`ex: { instance: "Arity mismatch: the destructure takes 1 positional values, and got 2" }`. The
named value is counted as a positional. A reply of positionals only (`return n, "box"`) works.

Tests: the case above on every target, beside `__tests__/destructure/slot_types.test.js`.

## Done

- An instance's reply comes back as its values, untagged. A destructure that takes a named item
  reads its last value as the named ones: erlang `bv_object_shaped(…, true)` (src/codegen/erlang/statements.js),
  rust `BvObject::shaped` (`replyObject`, one helper for rust's two destructure emitters, the one in a
  body and the one for an instance held at file level).
- Tests, every target (`slot_types.test.js`): `n, :label = b.mixed()`, `b` in a body and at file
  level. Probed too, each passing on js, erlang and rust: `:label = b.mixed()` alone, `(n, :label)`,
  `n, ... = b.mixed()`.
- A destructure taking only positionals of such a reply reads by the pattern, so `(n) = b.mixed()`
  would count the named part: `a-positional-destructure-of-an-instance-s-mixed-reply` (To Do).
