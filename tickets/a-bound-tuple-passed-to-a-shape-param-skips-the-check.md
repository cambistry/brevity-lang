---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-bound-tuple-passed-to-a-shape-param-skips-the-check
---
# A bound tuple passed to a shape param skips the shape check

Found rewriting tests off `Tuple` (`a-tuple-is-a-form-not-a-type`):

```brevity
g = (o (Integer, n: Integer)) -> 1
@f = {
  o = (1, 2)
  return g(o)          \ compiles: (Integer, Integer) is not (Integer, n: Integer)
}
```

The same value with its shape written (`o (Integer, Integer) = (1, 2)`) is a compile error,
as it should be. A bind of a tuple literal takes its shape (`literalShape`, src/validate.js), but
the call check sees the held `'Tuple'` and lets it through (`acceptsArg`: `'Tuple'` narrows to any
shape). Silent acceptance: the bind's shape should be checked against the param's, on every
target.
