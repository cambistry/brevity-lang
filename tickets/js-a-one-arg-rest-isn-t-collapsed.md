---
created: 2026-12-20
---
# js: a one-arg rest isn't collapsed

```brevity
allOf = (...ys) -> { return ys }

@whole = (...xs) -> { return xs }
@bound = (x Integer) -> {
  v = allOf(x)
  return v, 1
}
```

`whole` given `5`: js `re: [5], ty: ['Integer']`, erlang `re: 5`. `bound(5)`: js `[[5], 1]`, erlang
`[5, 1]`. A reply collapses (memory/checking_claims.md): one value is that value. Want erlang's
replies on js, tested.
