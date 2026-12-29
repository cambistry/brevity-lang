---
created: 2026-12-21
---
# Fix: A function value in a slot declared wider than it goes out untagged, or as Text

Follow-up of `an-instance-s-function-value-replied-out-of-the-file-is-text-on-erlang-and-rust` (its
review's `viaId`, 2026-12-21). That branch tags a function value replied through a param declared
wider than it (`() -> (Anything)`) by the value's own signature.

Problem: these shapes fail the same way on `main` (af01473c2) and on that branch:

```brevity
g5 = () -> 5
idNamed = (f () -> (Anything)) -> { return k: f }
C = () -> *{
  @pass = (f () -> (Anything)) -> { return f }
}
c = C()
held *(() -> (Anything)) = &g5
@named = { return idNamed(&g5) }
@typed = {
  k () -> (Anything) = &g5
  return k
}
@inClass = { return c.pass(&g5) }
@cell = { return held }
```

| shape | js | erlang | rust |
|---|---|---|---|
| `named` | `ty: { k: […'Anything'] }` | right | right |
| `typed` | right (that branch) | `re: '\#<:~g5>'`, `ty: 'Text'` | same as erlang |
| `inClass` | `re: ['Anything']` | right | `re: ['Anything']` |
| `cell` | `ex: error` | `\#<:~g5>`, Text | `re: []`, `ty: []` |

Expect: on every target, `re: '#<:~g5>'` (in `k` for `named`), `ty: ['%f', { re: ['Integer'],
writes: false }]`, the value's own tag (notes/every-name-is-typed-2026-12-08.md), with a test beside
`__tests__/cam/instance_function_values.test.js`.

## Note from review of `an-instance-s-function-value-replied-out-of-the-file-is-text-on-erlang-and-rust` (2026-12-22)

Problem: three more shapes where a slot's type goes out in place of the value's, the same on `main`
(af01473c2) and that branch:

```brevity
g5 = () -> 5
any1 = (x Anything) -> 1
id = (f () -> (Anything)) -> f
idU = (f () -> (Integer | Text)) -> f
narrowArgs = (f (Integer) -> (Integer)) -> f
Box = () -> *{
  @wide = { return id(&g5) }
}
b = Box()
@viaUnion = { return idU(&g5) }
@contraArgs = { return narrowArgs(&any1) }
@classWide = { return b.wide() }
```

| shape | js | erlang | rust | expect, every target |
|---|---|---|---|---|
| `viaUnion`, a reply declared a union | `re: [['%or', 'Integer', 'Text']]` | the same | the same | `re: ['Integer']` |
| `contraArgs`, a value taking wider args than its slot | `args: ['Integer']` | the same | the same | `args: ['Anything'], re: ['Integer']` |
| `classWide`, an instance's handler returning `id(&g5)` | `ex: error` | `#<:~Box:1:~g5>`, `re: ['Integer']` | the same as erlang | erlang's |

Expect: each is the value's own tag (notes/every-name-is-typed-2026-12-08.md), args as well as
replies.

## Closed (2026-12-29)

Merged into `a-dynamic-value-is-read-by-its-slot-s-type`, `erlang-doesn-t-read-a-function-value-s-own-type`, `rust-doesn-t-read-a-function-value-s-own-type`.
