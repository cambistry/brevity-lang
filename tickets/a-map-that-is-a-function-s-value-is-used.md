---
created: 2026-12-04
---
# A map that is a function's value is used

Blocks `the-bv-board-s-columns-watch-only-the-tickets-they-show`.

```brevity
slugs = { ["a", "b"] }
@rows = { List.map(slugs) (slug) -> { Text.upper(slug) } }
```

fails "A 'map' whose value is unused: 'over' is the form for effects". The body's one
expression is its value: it parses as an `ExprStatement`, and `settleUnusedMaps`
(`src/parser.js`) throws for any `ExprStatement` whose expression is a `map`. It should throw
only where the value is dropped: not for the last statement of a body whose value is its reply.
Binding it (`r List[Text] = List.map(…) …; return r`) works.
