---
created: 2026-12-20
---
# A lambda in a cell of a higher-order function type is refused

Found working `a-cell-of-a-writing-function-type-takes-no-lambda` (2026-12-20), on `main`
(165220cf9) and that branch alike.

```brevity
ap *(f: (Integer) => (Integer)) -> (Integer) = (f: (Integer) => (Integer)) : Integer -> 1
@h = { ap(f: (x Integer) -> x) }
```

Problem: refused, "function signature mismatch: expected (f: (Integer) => (Integer)) -> (Integer),
got (f: (Integer) => (Integer)) -> (Integer)) -> (Integer)". The lambda's own signature text
(src/parser.js `getFunctionLiteralSignature`) renders a function-typed param badly: an extra
`) -> (Integer)`. A positional function-typed entry in a cell's type, `*(() -> ()) -> (Integer)`,
doesn't parse ("Expected identifier or type in function type input"). The neighbouring tests
write it in a typed name (`pos (() -> ()) -> (n: Integer)`), so that may be a second gap.

Expected: the lambda fits its cell (its profile matched, its writes claim held to the arrows), and
`ap(f: …)` replies `1` on every target. Whether the positional form is a cell type's spelling:
check the notes and tests first.
