---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-grouped-value-replied-with-an-operator-after-it-doesn-t-parse
---
# Fix: a grouped value replied with an operator after it doesn't parse

Problem: `@g = (n Integer) -> (n + 1) * 2` fails "Expected a line break or ';' after a statement,
got STAR '*'", and `return (n + 1) * 2` fails "Expected RBRACE, got STAR". A reply's leading paren
is read as the reply's own parens (`return (x, k: 2)`), so the `* 2` after it is left over. `g
Integer = (n) * 2` in a body parses, as it should. On `main` as of 47cb2b19; met in
`parens-build-a-tuple-in-an-argument-and-an-annotated-bind`.

Expect: both parse. A reply's parens are the reply's only when they close the statement; otherwise
they group a value (or build a tuple) inside the expression replied.

## Done

On `t/parse-errors-and-diagnostics-say-what-is-wrong`, commit 993004ce7. A test only: both forms parse
on `main` (748ed2e87), from an earlier change; nothing tested the reply form.

- `__tests__/core_types/tuple_parens.test.js`: `@groupedReply = (n Integer) -> (n + 1) * 2` and
  `@groupedReturn` (`return (n + 1) * 3`), beside `(n) * 2` bound.

### Probed

| What | Result |
|---|---|
| both forms compiled on `main`, js | compile; generated `_bv_int_op(_bv_int_op(n, '+', 1n), '*', 2n)` |
| `tuple_parens`, js, erlang, rust, browser | 20 passed (`groupedReply 4` 10, `groupedReturn 4` 15) |
