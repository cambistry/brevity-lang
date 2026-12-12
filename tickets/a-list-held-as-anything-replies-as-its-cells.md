---
created: 2026-12-09
---
# A List held as Anything replies as its cells

On js (`main` at 7af6640b, and the one-slot-tuple branch), a List literal bound to an `Anything`
name and replied goes out as its persistent cells, not as a list:

```
@mixed = () -> {
  v Anything = [1, "a"]
  return v
}
```

`{ id: '8', op: 'mixed', from: 'c' }` replies
`re: [{ head: 1, tail: { head: 'a', tail: [] } }]`, `ty: [['Integer', 'Text']]` on `main`.
Expected (notes/opre-one-slot-tuple-2026-12-09.md): `re: [1, 'a']`,
`ty: ['%t', 'List', [['%or', 'Integer', 'Text']]]`. Erlang and Rust not yet checked.

Found by `opre-a-one-slot-tuple-should-travel-as-its-value`.

Done when: the shape replies the List on every target, with a runtime test.

## Also (2026-12-09)

Found reviewing `erlang-an-untyped-bind-of-an-anything-param-sends-it-as`: the same through a
param, on js (`main` edd1ede8). Erlang and rust reply the List there.

```brevity
@list = (an Anything) -> {
  v = an
  return v
}
@callList = { return @list([1, 2]) }
```

`re: [{ head: 1, tail: { head: 2, tail: [] } }]`, `ty: [['%t', 'List', ['Integer']]]`.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a mixed List held as anything`
- `a List held by an anything param`
