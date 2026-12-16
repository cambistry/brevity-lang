---
created: 2026-12-16
---
# A term's value spread into a reply or a tuple isn't taken apart

Found migrating `object_names.test.js` in `a-bound-name-is-never-typed-by-a-raw-tuple-shape`;
`main` (fd4bbbbf) replies the same.

```brevity
term M(m: Integer)
@both = {
  a = M(m: 2)
  return ...a, n: 1
}
both2 = (a M) -> {
  return ...a, n: 1
}
@via = {
  :m Integer, :n Integer = both2(M(m: 2))
  return :m, :n
}
```

- js: `@both` replies `re: { __type: ':M', m: 2, n: 1 }, ty: { __type: 'Text', m: 'Integer', n: 'Integer' }`:
  the value's type marker leaks as a field. `@via` replies `{ m: 2, n: 1 }`.
- erlang: `@both` replies `re: [{ __type: ':M', m: 2 }, { n: 1 }], ty: [':M', { n: 'Integer' }]`:
  the value stays one positional. `@via` fails: "'m': no field m to destructure".
- The front end types the spread as one slot of `:M` (src/return_shapes.js `spreadSlots` knows
  only a shape).

Wanted: a spread of a term's value gives its fields, as a destructure's `...o` does:
`re: { m: 2, n: 1 }, ty: { m: 'Integer', n: 'Integer' }` for both, on every target, with runtime
tests; or, if a term's value isn't to spread into a tuple, a compile error saying so.
