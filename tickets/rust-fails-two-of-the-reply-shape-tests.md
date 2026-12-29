---
created: 2026-12-29
after: fix-erlang-runs-the-statements-after-a-guard-before-it
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-fails-two-of-the-reply-shape-tests
---
# Fix: rust fails two of the reply-shape tests: a recursive destructure and a last value's tag

Both found readying `retire-the-reply-shape-matrix-for-targeted-tests` (2026-12-29), which
waits on them; both the same on `main` (5af0c8b46). Two separate faults, in one ticket as both are
rust's and hold up the same one.

## 1. Compiling a destructure of a recursive local function's reply never ends

Problem: rust's compile throws `RangeError: Maximum call stack size exceeded`: 
`genRustDestructureAssign` and `genRustDestructureAssignBody` (src/codegen/rust/statements.js
1229, 1352) call each other without end.

```brevity
@span = (n Integer) -> {
  span = (k Integer) -> {
    if k <= 1 { return (1, 1) }
    lo, hi = span(k - 1)
    return (lo, hi + k)
  }
  x, y = span(n)
  return (x, y)
}
```

js and the front end compile it; `op: { span: 4 }` on js replies `re: [1, 10], ty: ['Integer', 'Integer']`.

Expect: rust compiles it and replies the same. The runtime case is
`retire-the-reply-shape-matrix-for-targeted-tests`'s `__tests__/types/reply_harvested_reads.test.js`.

`a-recursive-local-function-replying-several-values` has the same program, and its branch
(`t/a-recursive-local-function-replying-several-values`) has a rust fix its review found right:
a function that calls itself isn't inlined into the destructure (src/codegen/rust/statements.js), and
the guards a body starts with come before its binds (src/codegen/rust/handlers.js). Draw on those and
its test; its erlang part was sent back, and erlang is
`fix-erlang-runs-the-statements-after-a-guard-before-it`'s.

## 2. A body's last value of Anything holding a term is tagged by its fields

Problem: a tail value of `Anything` that holds a term goes with its fields' tag on rust, not the
term's. Replied by `return`, it's right.

```brevity
term P(k: Integer)
@tailAnything = {
  a Anything = P(k: 1)
  a
}
@replyAnything = {
  a Anything = P(k: 1)
  return a
}
```

| | js | rust |
|---|---|---|
| `tailAnything` | `re: { k: 1 }, ty: ':P'` | `re: { k: 1 }, ty: { k: 'Integer' }` |
| `replyAnything` | `re: { k: 1 }, ty: ':P'` | `re: { k: 1 }, ty: ':P'` |

The tree tags the tail `{ kind: 'value', members: [[':P', ':P']] }`, as the reply's field.

Expect: `ty: ':P'` on every target. The runtime case is
`retire-the-reply-shape-matrix-for-targeted-tests`'s `__tests__/types/reply_rendering.test.js`.

## Merged from

- `fix-rust-compiling-a-destructure-of-a-recursive-local-function-s-reply-never-ends`
- `fix-rust-tags-a-body-s-last-value-of-anything-holding-a-term-by-its-fields`

## Blocked

Waits on `fix-erlang-runs-the-statements-after-a-guard-before-it` landing (Chriss-Mac-mini's, in
WIP). Its front-end fix (src/branch_order.js: whatever follows a guard is its `else`) is what makes
part 1's `@span` end at run time: rust emits a lambda's binds before its guard, so `span(k - 1)`
recurses without end. The drawn branch's rust-only answer to that (src/codegen/rust/handlers.js,
the guards a lambda starts with before its binds) is not taken: it decides guard order in rust's
codegen, a shared rule the front end now decides.

Done, on `t/rust-fails-two-of-the-reply-shape-tests` (one `WIP:` commit):
- Part 2: src/codegen/rust/handlers.js holds a tail value and reads its tag off it before its
  wire form (the wire form drops a term's `__type`). `tailAnything` replies `ty: ':P'`. Tests in
  `__tests__/types/term_value_replies.test.js`: one held as `Anything`, at a handler's tail, by
  `return`, at a class's function's tail, at a lambda's; green on js, erlang and rust.
- Part 1: src/codegen/rust/statements.js, from `t/a-recursive-local-function-replying-several-values`:
  a local function that calls itself, or takes a rest, isn't inlined into a destructure. Rust
  compiles `@span`. Its test, `__tests__/functions/recursion.test.js` (from that branch), fails on
  erlang (timeout) and rust (no reply) until the guard fix lands.

Next: once it lands, rebase onto `main`, run the recursion test on every target, probe (the
self-review's shapes: a tail of `Anything` in a private function, a guard and a tail, a destructure
of a recursive call in a class's function and a handler), the `### Probed` table, full suite, ready.
