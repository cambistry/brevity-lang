---
created: 2026-12-31
branch: t/fix-a-public-constant-whose-value-starts-with-a-group-is-read-as-a-function-s-params
---
# Fix: a public constant whose value starts with a group is read as a function's params

From the review of `a-grouped-value-replied-with-an-operator-after-it-doesn-t-parse` (2026-12-31). On `main`
(748ed2e87) and `t/parse-errors-and-diagnostics-say-what-is-wrong` alike, every target.

Problem:

```brevity
@konst = (1 + 2) * 3
```

Compile error: `Expected ',' between params, got PLUS '+' (line 1)`. `@konst = (1 + 2)` the same. The
`(` after `@konst =` is taken for a function's params whatever follows it. A file binding of no `@`
(`x = (1 + 2) * 3`, `x Integer = (1 + 2) * 3`), the same in a body, and `x = (n) * 3`, all parse; and a
reply's leading group does (`@g = (n Integer) -> (n + 1) * 2`).

Expect: a public constant's parens are a function's params only when an arrow (or a reply type) follows
them; otherwise they group a value (or build a tuple), as a reply's do. Then

```
→ { id: '1', op: 'konst', fr: 'c' }
← { id: '1', re: 9, ty: 'Integer', to: 'c' }
```

on every target.

Tests: a runtime test, every target, in `__tests__/core_types/tuple_parens.test.js`, beside `groupedReply`.
