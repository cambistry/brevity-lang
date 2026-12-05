---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/4b37cfa8ff0da28bb152f960b2f24146ca9794d7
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

## Found on the way

Fixing the check let a map-valued function run, which showed two more gaps, fixed here:

- **js sent a List tail value as its cells** (`@w = { [1, 2] }` replied `{head, tail}`):
  `return v` converts to an array, an implicit reply didn't. It does, as `return` does; an own
  call's reply is already an array and passes as it is.
- **A function whose value is a call to another of its actor's functions was tagged by its
  value** (`@b = { @a }`, `@a` a List): the call's type was found for an operand or a lambda's
  value, not for a function's. A function's tail is typed as an operand. All targets.
