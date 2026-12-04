---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/df5858d15c23a81b4e4bcce24b7f20687796fae2
---
# Fix: `as` before `??`, and `as` inside parens, don't parse

Found in `investigate-nullable-type-suffix`. On `main`:

```brevity
@f = (y Text) {
  x Text = null as Text ?? y     // Expected a line break or ';' after a statement, got NULL_COALESCE
  z Text = (null as Text) ?? y   // Expected RPAREN, got KEYWORD 'as'
  return x
}
```

Decide `as`'s precedence against `??` (and the other binary operators), so that one of these
reads as "coerce, then default". Then both parse, on every target, with tests.

## Decision (2026-12-01, the user)

`as` binds tighter than `??` and looser than arithmetic and comparison (as `g(1) + 10 as Integer`
reads today): `a + b as T ?? d` is `((a + b) as T) ?? d`, "coerce, then default".
`(x as T)` in parens parses in any position.
