---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/commit/f21c149f847ccf692768fd5f4a9c9c2e10c2e634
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

## Rejected (the user, 2026-12-07)

The branch (`t/a-bound-tuple-passed-to-a-shape-param-skips-the-check`, 2b97f01a) fixes the call
check alone: a pre-scan of the body (`boundShapes`, `src/validate.js`) gives a name bound once to
a tuple literal the literal's shape, for call arguments only. The type environment still holds
`'Tuple'` for `o`, so every other check that reads it (a return, a typed bind
`p (Integer, n: Integer) = o`, an operator) still lets any shape through. A second source of
type truth, as `a-bind-of-a-value-nothing-types-is-a-compile-error` was rejected for. A name
bound twice is dropped from the scan, so `o = (1, 2); o = (3, 4); g(o)` still compiles.

Wanted: a bind of a tuple literal records its shape in the type environment, as
`notes/tuple-is-a-form-2026-12-07.md` says (`a = (x: 1, y: 2)` is typed `(x: Integer, y: Integer)`),
so every check sees the shape and none sees `'Tuple'`. A rebind takes the type the name has.
Keep the three tests; add one for the rebind and one for a typed bind from `o`. Drop the
pre-scan. Moved to Queued.

Answered by f21c149f (a-bound-tuple-passed-to-a-shape-param-skips-the-check).
