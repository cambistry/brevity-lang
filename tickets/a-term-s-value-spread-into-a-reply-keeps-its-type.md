---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-term-s-value-spread-into-a-reply-keeps-its-type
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

## Decided (2026-12-18, a default the notes settle)

- **A type's value isn't spread where a tuple is made:** a compile error. `...v` reads a value's
  fields "as a bind or a destructure takes them… Anywhere else it is refused" (src/spread_reads.js,
  from notes/a-type-value-destructures-only-by-spread-2026-12-05.md: "A declared type's value is
  one value. It isn't destructured… until it is spread", in a bind or a destructure). Its fields
  reach a reply by a destructure first: `:m = ...a`, then `return :m, n: 1`.

## Done

- src/validate.js `checkTypeValueSpreads`: a spread whose value is a declared type's, in a reply
  or a tuple written out, is refused: "'...a' takes a M apart where a tuple is made: a type's value
  is taken apart by a destructure, '… = ...a', and its names replied". A rest param's spread
  (`return ...xs, n: 1`) forwards as before.
- Tests: `__tests__/types/spread_reads.test.js`: the reply, a param's, and a tuple written out
  refused; a type's value taken apart and its names replied beside others, every target.

### Probed

| Shape | `main` | branch |
|---|---|---|
| `a = M(m: 2)`, `return ...a, n: 1` | js `{ __type: ':M', m: 2, n: 1 }`; erlang `[{ __type… }, { n: 1 }]` | refused |
| `both2 = (a M) -> { return ...a, n: 1 }`, destructured by a caller | js `{ m: 2, n: 1 }`; erlang "no field m" | refused |
| `b = (...a, n: 1)` | compiles, `a` one positional | refused (line 4) |
| `return ...xs, n: 1`, xs a rest param | compiles | the same |
| `n, :label = ...m`, `return n, :label, k: 1` | not run | `[7, { label: 'x', k: 1 }]`, all three |
