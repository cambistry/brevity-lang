---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/only-a-body-s-last-statement-is-its-value
---
# Only a body's last statement is its value

From review of `a-typed-writer-s-bare-tail-call-never-replies` (accepted 2026-12-07 with this
follow-up).

The parser marks an `if` statement in the middle of a body as an `ImplicitReturn` (a value), and a
call written last as an `ExprStatement`; each target takes the body's last `ImplicitReturn` as its
value. So a body with an `if` and a call last replied the `if`'s value (the board's `settle!`
hung). That ticket patched it in `valueLast` (`src/parser.js`): a call last is promoted to the
value when anything before it is an `ImplicitReturn`.

Want, per `notes/what-a-bind-evaluates-to-2026-12-06.md` ("a body's value is its last expression,
always"): only the last statement of a body is ever its value. An `if`, or any expression, earlier
in the body is a statement. Then remove `valueLast`. Find first what reads a mid-body
`ImplicitReturn` on each target (js, erlang, rust) and settle it.

Tests: `__tests__/functions/tail_after_if.test.js` stays green; add a body with two `if`
statements and a value last, and one whose last line is a non-call expression after an `if`.

## Also (from review of `rust-inliners-drop-statements-they-don-t-generate`, 2026-12-08)

That ticket's rust inliners take a function's value as the first statement that replies
(`inlinedValue` in src/codegen/rust/statements.js, `genRecursiveFnDef` in
src/codegen/rust/expressions.js), and a guard `if` is one. On `main` and on rust only, this fails
with "An if block can't hold a Return statement"; js compiles it:

```brevity
fact = (k Integer) : Integer -> {
  if k <= 1 { return 1 }
  k * fact(k - 1)
}
```

Want: both take their value by `bodyValue` (the last statement), and a recursive function's guard
`if` is generated as one. Test: that case at runtime on every target.

## Done (2026-12-08)

- Every reader of a body's value outside the rust inliners takes it by `bodyValue`
  (src/type_infer.js): the last line, where it's an `ImplicitReturn`, past what the compiler adds
  after it (`CellNotify`, `FnReplay`, `EntryReplay`) and a silent body's `.`. A guard `if` before
  it is never the value. js classes.js, rust handlers.js and expressions.js, erlang program.js,
  validate.js, type_infer.js.
- Tests in `tail_after_if.test.js`: two guards then a value; an `if` statement then a value that
  isn't a call; every target.
- Split: removing `valueLast` and the "Also" part need the rust inliners rewritten by
  `rust-inliners-drop-statements-they-don-t-generate` (Accepted): they drop a body's guards and
  find its value by the first `ImplicitReturn`. Filed as
  `valuelast-goes-once-the-rust-inliners-take-a-body-s-value` (Queued, top).
