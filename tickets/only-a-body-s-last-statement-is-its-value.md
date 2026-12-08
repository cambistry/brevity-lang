---
created: 2026-12-07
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

## Blocked

Waits on `rust-inliners-drop-statements-they-don-t-generate` (Accepted, not on `main`): its
`inlinedValue` is part of this, and it rewrites the rust inliners this touches. Nothing kept on the
branch.

Found while probing (2026-12-08): demoting every mid-body `ImplicitReturn` to an `ExprStatement`
in the parser breaks 97 js tests: a guard `if` (one whose branch returns) mid-body is an
`ImplicitReturn` of its `IfExpr`, and every target generates the early return from that shape.
So the fix is in the readers, not the parser: each target picks the body's value by
`filter/find/findLast(… 'ImplicitReturn')` (about 70 sites: js classes.js 106/295, rust
handlers.js 88/123/312/614/845/913, rust expressions.js 749/1479/1914/1925, erlang
program.js 1507, …). Plan: one shared `bodyValue(body)` (the last statement, when it's an
`ImplicitReturn` or a value-giving call), every reader through it, guards kept as they are,
then `valueLast` (src/parser.js) goes.
