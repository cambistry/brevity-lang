---
created: 2026-12-22
---
# Fix: A forwarded reply's named value into a remote service's call isn't dropped

Found working
`a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args`
(2026-12-22).

Expect: a call's reply alone in another call's parens is passed on as its args, and a named value
the callee takes no param for is dropped (notes/tuple-is-the-supertype-of-terms-2026-12-19.md).

Problem: the lowering (`src/as_check.js` `takenNames`) knows the params of an own function and of an
instance of a class here. A remote service's function's params aren't known there, so its named
values are all sent on, and the check (`src/validate.js` `extractCallArgs`) passes them.

```brevity
two = () -> (1, k: 2)
@go = { Svc.h(two()) }    // Svc's h = (x Integer) -> x
```

## Work

- Find: probe it over opre: what `Svc.h` receives and replies, on every target.
- Expect: if `k` reaches `h` and errors or is refused there, it's dropped where the callee's params
  are known (the dependency's types), as for an own function. Runtime test over opre.

## Closed (2026-12-29)

Merged into `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`.
