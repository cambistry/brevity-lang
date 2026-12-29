---
created: 2026-12-07
---
# Fix: a grouped value replied with an operator after it doesn't parse

Problem: `@g = (n Integer) -> (n + 1) * 2` fails "Expected a line break or ';' after a statement,
got STAR '*'", and `return (n + 1) * 2` fails "Expected RBRACE, got STAR". A reply's leading paren
is read as the reply's own parens (`return (x, k: 2)`), so the `* 2` after it is left over. `g
Integer = (n) * 2` in a body parses, as it should. On `main` as of 47cb2b19; met in
`parens-build-a-tuple-in-an-argument-and-an-annotated-bind`.

Expect: both parse. A reply's parens are the reply's only when they close the statement; otherwise
they group a value (or build a tuple) inside the expression replied.
