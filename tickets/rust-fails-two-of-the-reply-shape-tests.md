---
created: 2026-12-29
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
