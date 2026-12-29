---
created: 2026-12-20
---
# Fix: JS: a one-arg rest isn't collapsed

Problem:

```brevity
allOf = (...ys) -> { return ys }

@whole = (...xs) -> { return xs }
@bound = (x Integer) -> {
  v = allOf(x)
  return v, 1
}
```

`whole` given `5`: js `re: [5], ty: ['Integer']`, erlang `re: 5`. `bound(5)`: js `[[5], 1]`, erlang
`[5, 1]`.

Expect: erlang's replies on js, tested. A reply collapses (memory/checking_claims.md): one value is
that value.

## Closed (2026-12-29)

Every program here is a compile error: a rest param takes its type, and no rest param compiles until gathering is built (notes/rest-param-takes-its-type-2026-12-23.md). What a rest holds, and its tests on every target, are `lists-spread-into-and-gather-from-tuples`'s.
