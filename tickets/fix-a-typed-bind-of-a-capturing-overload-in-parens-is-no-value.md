---
created: 2026-12-30
after: two-function-values-share-an-address-or-have-none
---
# Fix: a typed bind of a capturing overload in parens is no value

Found working `two-function-values-share-an-address-or-have-none` (2026-12-30).

Problem: an overload in parens that reads its function's names is a value when its bind is untyped,
its captures kept in cells (`an-overload-that-reads-its-function-s-names-is-no-value`). Typed, the same
group is refused:

```brevity
@make = (n Integer) -> {
  g (Integer) -> (Integer) = ((x Integer) -> x + n, else -> -1)
  return &g      \ An overload in parens reads 'n' of the function it's in, so it's called where it's bound, not passed as a value
}
```

`g = ((x Integer) -> x + n, else -> -1)` compiles, and so does `g = (0 -> n, (x Integer) -> x + n)`.
With the type, both refuse (src/parser.js `liftOverload`, `asValue`: the typed bind's group takes its
captures as leading args, with no cells).

Expect: a typed bind's group keeps its captures as an untyped one's does, and as a value it's a
construction (`constructs`, as `two-function-values-share-an-address-or-have-none` built): bound,
passed, replied, on every target.

## Waits on

`two-function-values-share-an-address-or-have-none` (Accepted, not landed): the Expect makes the typed group's value a construction as that branch builds one (`constructs`), which `main` doesn't have yet.
