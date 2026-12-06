---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-destructure-of-an-object-led-by-a-name-doesn-t-parse
---
# A destructure of an Object led by a name doesn't parse

Met in `investigate-what-a-bind-or-destructure-evaluates-to`. A destructure with two or more
names fails to parse when the Object it takes, in parens or bare, starts with a name:

```brevity
a, b = (n + 0, 2)     \ Expected RPAREN, got IDENT 'n'
a, :k = (n, k: 1)     \ the same
a, b = n, n           \ Expected a line break or ';' after a statement, got COMMA
```

These parse: `a, b = (1, 2)`, `a, b = 1, 2`, `a, :k = (1, k: n)`, `a, :k = Object(n, k: 1)`,
`x Object = (n, k: 1)`, and `a, :k = o` for a named Object. So it's the parse of a destructure's
value, not the Object: `(…)` and a bare `1, 2` are `Object(…)`
(notes/a-type-value-destructures-only-by-spread-2026-12-05.md).

Want: each parses as its `Object(…)` spelling does, and a test of the three above on every target.
