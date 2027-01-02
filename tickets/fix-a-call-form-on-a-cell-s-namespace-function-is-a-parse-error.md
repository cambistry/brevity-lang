---
created: 2026-12-31
branch: t/fix-a-call-form-on-a-cell-s-namespace-function-is-a-parse-error
---
# Fix: a call form on a cell's namespace function is a parse error

Follow-up of `a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors` (its review,
2026-12-31); `main` the same.

Problem: on a cell, `t.upper` is `Text.upper(t)` (notes/type-namespaces-settled-2026-11-27.md) and replies
`'A'`; written with parens it fails as a parse error that says nothing of what's wrong.

```brevity
t *Text = "a"
@go = { return t.upper() }
```

gives "Expected RBRACE, got LPAREN (line 2)".

Expect: whether `t.upper()` on a cell is the same call (parens optional on a zero-arity call,
notes/zero-arity-calls-2026-11-06.md) decided, and then compiled as `Text.upper(t)`, or refused naming the
form (`write 't.upper'`); a test of it.
