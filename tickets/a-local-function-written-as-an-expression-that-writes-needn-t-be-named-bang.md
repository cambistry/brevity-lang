---
created: 2026-12-20
---
# A local function written as an expression that writes needn't be named `!`

Follow-up of `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param` (accepted
2026-12-20). On `main` (81e3ba5e3) and that branch alike.

```brevity
use S = "./s" as { f (() -> (Integer)) -> (Integer) }
c *Integer = 0
bump! = (x Integer) -> { c <- x }

@lew = () : Integer -> {
  g = () -> bump!(1)
  return S.f(&g)
}
```

Compiles. The same with a braced body (`g = () -> { bump!(1); return 1 }`) is refused: "'g'
writes (bump!(…)), so it must be named 'g!' or 'g.'". Effects checks a local function's name
against its braced body only.

With that ticket, a local function's tag claims what its name says, so `g` goes out
`["%f", { re: [...], writes: false }]`: a function that writes, claimed read-only, which a reading
param of another actor's takes. (On `main` it went out with no claim, and was refused there.)

That ticket made an anonymous function's expression body count for its definer's writes
(`@exprMap` must be `@exprMap!`, the user, 2026-12-20); a named local function's expression body
should be held to its name the same way.

## Want

- `g = () -> bump!(1)` refused as the braced form is, `g!` accepted; its tag then claims
  `writes: true`. A compile-error test, and the tag going out, on every target.
