---
created: 2026-11-30
commit: https://github.com/cambistry/brevity-lang/commit/bd44f1f5ab0d28264ae562d99ae6dbf63542bc0c
---
# Design: should a public class be usable as a template tag

From `remaining-gaps-in-a-a-a-as-separate-names` (templates).

Today: `<Box value={1} />` constructs a local class `Box`, and with only `@Box` declared it's
`'Box' isn't in scope — the public class is '@Box'`. `<@Box value={1} />` isn't a tag form: it
fails as `Unexpected token in expression: LT`.

Decide: whether `<@Box … />` constructs the public class, as `@Box(…)` does, or a public class is
never a tag (then the error should say so).

## Decision (2026-12-01)

Yes: a tag is a construction written as markup, so it takes the same names. `<@Box … />`
constructs the public class `@Box`, as `@Box(…)` does, and `<Box … />` the local `Box`.
