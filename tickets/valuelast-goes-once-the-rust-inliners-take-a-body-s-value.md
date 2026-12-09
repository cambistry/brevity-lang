---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/valuelast-goes-once-the-rust-inliners-take-a-body-s-value
---
# `valueLast` goes, once the rust inliners take a body's value from its last line

Split from `only-a-body-s-last-statement-is-its-value`, whose branch routes every other reader of
a body's value through `bodyValue` (src/type_infer.js): the last line, past what the compiler adds
and a silent body's `.`. Waits on `rust-inliners-drop-statements-they-don-t-generate` (Accepted),
which rewrites the rust inliners this needs.

Left:
- **`valueLast` (src/parser.js) goes.** Without it, a function with a guard and a call last
  (`joined` in `__tests__/functions/tail_after_if.test.js`) fails on rust: the inliners in
  src/codegen/rust/statements.js drop a body's guard `ImplicitReturn`s (`bodyStmts` filters them
  out) and take its value by `find(… 'ImplicitReturn')`, so with no promotion they find none.
  Route them through `bodyValue`, and take a call last as the value where the handlers' readers
  do.
- **The rust inliners' value by `bodyValue`** (`inlinedValue`, `genRecursiveFnDef`), and a
  recursive function's guard `if` generated as one. On rust only this fails ("An if block can't
  hold a Return statement"):

```brevity
fact = (k Integer) : Integer -> {
  if k <= 1 { return 1 }
  k * fact(k - 1)
}
```

Tests: `tail_after_if.test.js` green with `valueLast` gone; the `fact` case at runtime on every
target.

## Done

- `valueLast` (src/parser.js) is gone. `bodyValue` (src/type_infer.js) takes a value written as a
  statement after an `if` statement, as `valueLast` promoted it: a call, a built-in's (`List.join`),
  not a subscription, an `over`, a set or a silent call.
- The rust readers take a body's value from it: the guarded inliner, `inlinedValue`, the handlers
  (one helper, `handlerValue`; a handler still takes any trailing statement unless silent), the
  declared-return reply (src/declared_returns.js) and the tail-call reply after a guard
  (src/validate.js).
- Tests: `tail_after_if.test.js` green without `valueLast`; `fact` (a guard, then a call of itself)
  on every target.
