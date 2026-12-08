---
created: 2026-12-08
---
# A call on an instance a function replied, as a function's value, replies a named value

From review of `infer-type-types-actor-function-and-anything-values` (accepted 2026-12-08 with
this follow-up). Starts once that ticket has landed.

```brevity
Counter = *(n Integer) -> {
  @get = () -> value: n
  @one = { n }
}
mk = () -> Counter(10)
@tailNamed = { mk().get() }     \ js: "'_': the destructure got 0 values for 1"; erlang: error
@boundNamed = {                 \ the same
  c = mk()
  c.get()
}
@tailPos = { mk().one() }       \ replies 10: a positional reply works
```

Expected of both: `re: [{ value: 10 }], ty: [{ value: 'Integer' }]`. Probed on that ticket's
branch, js and erlang (2026-12-08); rust not run. The same call bound first passes
(`:value Integer = c.get()`), and so does an instance from a construction, on `main`:
`c = Counter(10)`, then `c.get()` as the function's value. So it is the function-replied
instance's path that reads a named reply as a positional one.

Tests: `@tailNamed` and `@boundNamed` at runtime on every target, beside
`__tests__/types/value_types.test.js`.

Before `no-type-is-a-compile-error-everywhere` (in WIP, flagged blocked) goes on.
