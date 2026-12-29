---
created: 2026-12-23
---
# Fix: JS: a destructure's one-slot rest isn't collapsed

Found probing `an-untyped-rest-param-is-refused`; on `main` too.

Problem:

```brevity
two = () -> { return 1, 2, k: "a" }
@restOf = {
  a, :k, ...more = two()
  return more
}
```

`restOf`: js `re: [2], ty: ['Integer']`; erlang and rust `re: 2, ty: 'Integer'`.

Expect: erlang's reply on js, tested on every target. A tuple of one slot is that slot's value
(notes/tuple-is-no-type-2026-12-23.md, the collapse rule), and a reply collapses
(memory/checking_claims.md).

The same bug as `js-a-one-arg-rest-isn-t-collapsed`, whose shapes are rest params, which
`an-untyped-rest-param-is-refused` makes compile errors; this is the shape that still reaches it.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `restOf` replies `re: 2, ty: 'Integer'` on js, erlang and rust.
