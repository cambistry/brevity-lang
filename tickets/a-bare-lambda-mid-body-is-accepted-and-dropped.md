---
created: 2026-12-07
---
# A bare lambda mid-body is accepted and dropped

```brevity
c *Integer = 0
@f! = (n Integer) -> {
  { c <- n }
  return c
}
```

compiles: the `{ c <- n }` line parses as an `ImplicitReturn` of a `Function` value that is never
run or used. A lambda literal as a statement with its value unused should be a compile error
(`memory/compiler.md`, no silent acceptance): an unused value, the error
`notes/writes-are-one-way-2026-12-07.md` gives `(c <- n)` as a statement (the user, 2026-12-07).
Any value expression (parens, a literal, a lambda) standing as a statement that isn't a reply
gets it. Whether `{ … }...` (a silent call of a lambda
literal) becomes a form is open in `notes/writes-are-one-way-2026-12-07.md`.

## Decision

Any value nothing uses is a compile error, per this ticket's text: the 2026-12-01 warning
(src/unused_values.js, "a value here does nothing") became the error, and a function written out
counts as a value. Recorded in notes/writes-are-one-way-2026-12-07.md.

## Blocked

Waits on the user, as `parallel-assignment-declares-public-cells` does: `review.mjs` brings `main`
up to `origin/main`, and local `main` has diverged (the user's unpushed `a527fd8d`). Push `main`,
or say whether I may rebase it.

Done, on `t/a-bare-lambda-mid-body-is-accepted-and-dropped` (2364f1dd): full suite and board tests
green on 2026-12-07. Next: `node kanban/review.mjs a-bare-lambda-mid-body-is-accepted-and-dropped
--test "npm run test && npm run test:board"`.
