---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/0893dc7f620429ba3e036e26081107dc13c6a950
---
# Fix: a union with a tuple after its `|` doesn't parse

Found migrating tests for `return-types-in-the-function-header`. `(Integer, Integer) | Integer`
parses; `Integer | (Integer, Integer)` fails with "unexpected PIPE". `parseTypeNode`
(`src/parser.js`) reads a union's members after `|` with `parseAtomicType` only when the next
token is a name (or `@` name), so a parenthesized member stops the union.

Want: any type after `|`, a tuple, a structure or a function type included, in every type
position, with tests.
