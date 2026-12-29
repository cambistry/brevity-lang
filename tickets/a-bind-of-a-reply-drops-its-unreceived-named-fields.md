---
created: 2026-12-20
---
# A bind of a reply should drop its unreceived named fields

Follow-up of `a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args`.

Decided there (2026-12-20, with the user): `g = (x Integer) -> x`, `two = () -> (1, k: 2)`,
`g(two())` replies 1: `g` is arity 1 and the reply destructures as one positional; the named `k`
has no receiver and is dropped (notes/tuple-is-the-supertype-of-terms-2026-12-19.md).

Today: this is refused on `main`, every target:

```brevity
two = () -> (1, k: 2)

@go = {
  a Integer = two()
  return a
}
```

Expect: not decided, to confirm with the user: a bind reads the reply as a call's params do, so this
replies 1. Then the same untyped (`a = two()`), and in a destructure (`a, b = three()` with `three =
() -> (1, 2, k: 3)`).
