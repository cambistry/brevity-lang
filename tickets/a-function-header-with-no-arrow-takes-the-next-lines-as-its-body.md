---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-header-with-no-arrow-takes-the-next-lines-as-its-body
---
# A function header with no arrow takes the next lines as its body

Found by `documentation-prose-accuracy` (2026-12-17), confirmed on `main` (d3d4e758) on js,
erlang and rust:

```brevity
@denseComputed = (a: Integer, b: Integer)
  return result: a + b
```

compiles, with no `->` or `-->`. `__tests__/functions/body_arrow.test.js` says a body follows its
arrow. `__tests__/functions/public_return.test.js:36-46` uses the form (`@denseComputed`,
`@denseMultiPos`, `@denseNamedParen`), so its cases pass on a form the language doesn't have.

## Want

- A header with no arrow followed by indented lines is a parse error where it's met
  (memory/compiler.md: no silent acceptance). Find what the parser takes it as, and what else
  that path accepts.
- `public_return.test.js`'s cases written with their arrow.
- A compile-error test of the arrowless form.

## Done

- What the parser took it as: after a header's params, a newline was skipped and whatever came
  next was the body (`parseBody()`), unless it was a `{`, the one token `arrowBeforeBrace`
  refused. The same path took a body on the same line: `core_types/structure.test.js` wrote 15
  handlers so, `@posTwo = (...args) a, b = args; return result: a`. All three places that parse a
  header with params (a file's handler, a class's, a `#` function) go through
  `arrowBeforeBrace` (src/parser.js): after params, only `->` or `-->` is taken, anything else
  is "Expected '->' or '-->' after the params, got …" (notes/lineal-bodies-2026-12-02.md: "Wherever
  a function is written, `(params)` is followed by `->` or `-->`").
- A private function, `f = (a Integer)` then its lines, already failed (its parens read as a
  value): an ordinary parse error, asserted as an error only.
- Tests: `functions/public_return.test.js`'s three `@dense…` handlers and
  `core_types/structure.test.js`'s fifteen written `-> { … }`; `functions/body_arrow.test.js`:
  a public handler's body on the next lines and on the same line, a private and a `#` function's.

### Probed

Compiled, `main` (6810718d) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| `@g = (a: Integer, b: Integer)`, `return …` on the next line | compiles | refused (line 3) |
| `@g = (...args) a, b = args; return result: a` | compiles | refused (line 2) |
| a class's `@f = (a Integer)`, `return a` on the next line | compiles | refused |
| `@g = (a Integer) : Integer`, `return a` on the next line | compiles | refused |
| `f = (a Integer, b Integer)`, `a + b` on the next line | refused ("Expected RPAREN") | the same |
| `#f = (a Integer)`, `a + 1` on the next line | refused (the same) | the same |
| `@g = (a Integer)`, `-> a + 1` on the next line | refused | the same |

The rewritten tests run on js, erlang, rust and browser in the full suite.
