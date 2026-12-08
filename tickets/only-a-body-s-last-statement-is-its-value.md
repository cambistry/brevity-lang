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
