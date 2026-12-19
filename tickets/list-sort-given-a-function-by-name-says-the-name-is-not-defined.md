---
created: 2026-12-19
---
# `List.sort` given a function by name says the name isn't defined

Found working `a-local-function-s-function-param-passed-to-a-list-function-fails` (2026-12-19), on
`main` (a87d98fb), every target.

```brevity
sorted = (c (Integer, Integer) -> (Boolean), n Integer) -> List.sort([n + 1, n], &c)
```

Refused: `'c' is not defined`, though `c` is the function's param. Written after the call
(`List.sort([n + 1, n]) &c`): `Expected a line break or ';' after a statement, got AMPERSAND_IDENT`.
`List.map`, `List.filter`, `List.find` and `reduce` all take a function by name (`&h`), a param's
included. The docs give `List.sort(list) fn`, a lambda written after the call.

## Want

- `List.sort` takes a function by name, a key's or a comparator's, as the other List functions
  do: `sorted((x Integer, y Integer) -> x < y, 4)` replies `[4, 5]` on every target.
- Else, if sort takes only a lambda written in place, an error that says so, not that a defined
  name isn't.
