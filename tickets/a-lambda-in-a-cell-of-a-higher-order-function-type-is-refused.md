---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lambda-in-a-cell-of-a-higher-order-function-type-is-refused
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

## Done

- The lambda's header reply type (`(…) : Integer ->`) is `declaredReturn`, which the parser's
  signature text (`getFunctionLiteralSignature`) didn't read. The fallback filling a missing
  reply type from the cell's type took the first arrow by regex, a function-typed input's `=>`,
  giving `Integer)) -> (Integer`. Both fixed in `src/parser.js`: the signature reads
  `returnType ?? declaredReturn`, and the fallback (only for a lambda with neither) takes the
  type's last top-level arrow (`replyTypeText`).
- The positional form is a cell type's spelling: a function type's inputs take positional entries
  (`(Integer) => (Integer)`), and a shape's take one in parens (`parseObjectType`). A function
  type's input in parens parses as one positional entry (`parseFunctionType`), in a cell's type,
  a param's and a typed name's alike.
- Test `__tests__/functions/higher_order_cells.test.js`: a named function-typed input, a
  positional one, a function-typed param given a lambda, a lambda with no header, a typed local
  name, on every target; and three mismatches refused.

### Probed

Compiled on js, erlang and rust, `main` (origin/main 165220cf9) beside the branch. The branch's
rows that compile are run in the test on js, erlang, rust and browser.

| shape | main (js, erlang, rust) | branch (js, erlang, rust) |
|---|---|---|
| the ticket's `ap *(f: (Integer) => (Integer)) -> (Integer)` cell, called `ap(f: …)` | signature mismatch | compiles; replies |
| `h *(Integer) -> (Integer) = (x Integer) : Integer -> x` (header) | compiles | compiles |
| the same without the header | compiles | compiles |
| `pa *(() -> (Integer)) -> (Integer)` (positional function input) | parse error | compiles; replies |
| a local function's param `(g (() -> (Integer)) -> (Integer))` given a lambda | parse error | compiles; replies |
| a typed local name `t (() -> (Integer)) -> (Integer) = …` | parse error | compiles; replies |
| `ap`'s cell, its lambda with no header | signature mismatch | compiles; replies |
| `h`'s cell, its lambda's header `: Text` | refused (declared type differs) | refused (signature mismatch) |

Not probed: a handler's (`@`) param of that type (a handler isn't called by its bare name, so the
test uses a local function), optional and bracketed function-typed inputs. The error names the
line after the binding, on `main` too: filed as
`a-function-signature-mismatch-names-the-line-after-its-binding`.
