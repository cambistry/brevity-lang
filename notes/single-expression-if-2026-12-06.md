# A single-expression `if`: `if (c) a else b` — 2026-12-06

The user (ticket `single-expression-if-else-style`): prefer `result = if (x > 0) "success" else
"failure"` to `result = if x > 0 { "success" } else { "failure" }`, "needlessly ugly".

## Decision

- **Style.** An `if` whose branches are each one value (a writer's bare call, `sync!`, too)
  is written with its condition in parens and no braces: `if (c) a else if (d) b else e`.
  Braces are for a branch of statements.
- **Anywhere a value stands,** a bind's right side, an element of a list, and as a statement: a
  body's last line `if (c) a else b` is the `if`'s value, as with braces. The condition ends at
  the `)` closing a group that opens it (the rule since 2026-11-26, d4437cae), and the branch
  is the rest of the line. A write on that line, `if (c) n <- v`, stays the one-line write.
- **One form.** `if (c) v` and `if c { v }` are the same branch: the parser builds the same
  node for both (a body of the one value), so no later pass tells them apart.
