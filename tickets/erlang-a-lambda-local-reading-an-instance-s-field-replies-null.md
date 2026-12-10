---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-lambda-local-reading-an-instance-s-field-replies-null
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

## Done

On `t/erlang-a-lambda-local-reading-an-instance-s-field-replies-null`.

- Erlang: a member read of an instance held by a name of the actor (`b.label`, `b.n`) is a
  message to it, its reply packed, but its code wasn't marked packed (`packedReplies`,
  src/codegen/erlang/expressions.js), so a lambda's reply of it was the packed reply: `null` on
  the wire. Both member-read paths (a child's `handle_op`, an instance process's
  `bv_inst_call_`) mark it; a lambda's reply field (`genReplyFieldVal`), its value (`oneOfCall`)
  and a scalar (`genExprScalar`) take its one value.
- Rust: a lambda's named or bound reply of a member read didn't build: `json!` of a block
  (`{ let _r = …; … }`) reads it as an object literal. `toJsonValue`'s fallbacks put a block in
  parens (`jsonOf`). That's item 3 of `rust-reply-shapes-that-don-t-build`.
- Tests on every target, `classes/instance_replies.test.js`: a lambda local reading the published
  param, the cell braced, bound, as its value, named; and in a class's function.

### Probed

The reply-shape matrix's two reads (an instance's published param, its cell) × 5 forms × 5
places, each in its own actor with a handler calling it, run on js, erlang and rust (`cargo`):

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| either read, every form, in a lambda (braced and not) | erlang | replies `null` (20) | replies the value |
| the published param, bound or typed, in a lambda | rust | doesn't build (4) | replies the value |
| either read, as the whole value, in a lambda | rust | doesn't build (4): a lambda local read out of scope | the same |
| every other shape (122) | js, erlang, rust | replies the value | replies the value |

The rust shapes left are item 1 of `rust-reply-shapes-that-don-t-build` (Queued). Also run, js and
erlang: a member read as an operand in a lambda (`w = () -> b.c + 1`) replies 5. Not probed: rust
for the operand.
