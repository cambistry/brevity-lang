---
created: 2026-12-09
---
# A term given to an Anything param is tagged as a List

Found reviewing `erlang-an-untyped-bind-of-an-anything-param-sends-it-as` (2026-12-09).

```brevity
term Entry(key: Text)
@list = (an Anything) -> {
  v = an
  return v
}
@callTerm = { return @list(Entry(key: "k")) }
```

`{ id: '1', op: 'callTerm', from: 'c' }` replies `re: [{ key: 'k' }]` with the value right and
the type lost:

| Target | `ty` |
|---|---|
| js (`main` edd1ede8 and the branch) | `['%t', 'List', [[{ key: 'Text' }]]]` |
| erlang, rust (the branch; `main` sends `$as` to the value) | `['%t', 'List', ['Tuple']]` |

Want: `ty: ':Entry'`. Not checked: a bare `return an` (no bind).

Done when: the term replies as an `Entry` on every target, with a runtime test.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a term held by an anything param`
