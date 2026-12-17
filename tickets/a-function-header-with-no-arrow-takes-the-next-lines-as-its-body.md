---
created: 2026-12-17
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
