---
created: 2026-12-01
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
