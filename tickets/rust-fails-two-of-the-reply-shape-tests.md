---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-fails-two-of-the-reply-shape-tests
blocked: paused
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

## Done

The guard fix it waited on landed (ae2b71d6e): rust and erlang end `@span` now. On
`t/rust-fails-two-of-the-reply-shape-tests`, rebased onto it:

- Part 1, src/codegen/rust/statements.js (drawn from `t/a-recursive-local-function-replying-several-values`):
  a local function that calls itself, or takes a rest, isn't inlined into a destructure; it is
  called through its value, as a typed bind's call is. Rust compiles `@span` and replies `[1, 10]`.
  Test: `__tests__/functions/recursion.test.js`, "a recursive local function past a guard", every target.
  The drawn branch's rust-only guard ordering (src/codegen/rust/handlers.js) is not taken: the
  front end decides it.
- Part 2, src/codegen/rust/handlers.js: a tail value is held, its tag read off it before its wire
  form (which drops a term's `__type`). `tailAnything` replies `ty: ':P'`; so does a union's tail
  (`a P | Integer = P(k: 5); a`), `ty: { k: 'Integer' }` on `main`.
- Found probing, src/codegen/rust/types.js `rustTypeWireWrap`: a union's or `Anything`'s wire
  form bound its value (`let _w: Value = a__1`), moving it, so a tag read after it didn't build
  (`borrow of moved value`): a term held as `Anything` replied past a guard, on `main` too. It
  borrows it.
- Tests: `__tests__/types/term_value_replies.test.js`: one held as `Anything` at a handler's tail,
  by `return`, at a class's function's tail, at a lambda's, past a guard (taken or not); one held
  as a union, at the tail. Every target.

### Probed

| Shape | js | erlang | main rust | branch rust |
|---|---|---|---|---|
| destructure of a file-level recursive function's reply (`spanTop(4)`) | `[1, 10]` | `[1, 10]` | `[1, 10]` | `[1, 10]` |
| the same in a class's function, called on an instance | `[1, 10]` | `[1, 10]` | `[1, 10]` | `[1, 10]` |
| the same in a lambda's lambda (`x + y`) | 11 | 11 | 11 | 11 |
| a local recursive function's (the ticket's `@span`) | `[1, 10]` | `[1, 10]` | overflow at 5af0c8b46 | `[1, 10]` |
| a private function's tail of `Anything` holding a term, replied | `ty: ':P'` | `ty: ':P'` | `ty: ':P'` | `ty: ':P'` |
| a handler's tail of `Anything` holding a term | `ty: ':P'` | `ty: ':P'` | `ty: { k: 'Integer' }` | `ty: ':P'` |
| the same past a guard, taken and not | `ty: ':P'` | `ty: ':P'` | doesn't build | `ty: ':P'` |
| a class's function's tail, called on an instance | `ty: ':P'` | `ty: ':P'` | `ty: ':P'` | `ty: ':P'` |
| a tail of a union (`P \| Integer`) holding a term | `ty: ':P'` | `ty: ':P'` | `ty: { k: 'Integer' }` | `ty: ':P'` |

js and erlang are the same on `main` and the branch. Not probed: named replies of `Anything`, the
deferred path.
