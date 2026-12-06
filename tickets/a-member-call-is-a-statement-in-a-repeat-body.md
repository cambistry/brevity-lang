---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/cf9500b2d1ab99174a3ffc7541f128b2d405aaf1
---
# A member call is a statement in a repeat body

`repeat while … { c.fill!(cs) }` and `repeat while … { Tickets.window!(s, 0, 0)... }` fail to
parse: "Unexpected token in while body". The while-body parser (src/parser.js, near "Unexpected
token in while body") takes a call statement only as `f(…)` (IDENT then LPAREN), not a call on a
member or a launch of one. A function body takes them. Found writing the bv board's Columns,
which call a helper instead.
