---
created: 2026-12-22
---
# Fix: A declared shape with a slot missing compiles

Found reviewing `a-function-s-value-that-is-an-actor-typed-text-isn-t-asked`; on `main`
(af01473c2) and that branch alike.

Problem: both of these compile:

```brevity
pm = () : (Text, Integer) -> {
  return "a"
}
nm = () : (t: Text, u: Integer) -> (t: "a")
@positional = { return pm() }
@named = { return nm() }
```

A slot of the wrong type is refused (`: (t: Text, u: Integer) -> (t: 5, u: 2)`: "Cannot render
Integer as Text"), a slot left out isn't. `named` replies `re: { t: 'a' }` with `ty: { t: 'Text' }`
on js and rust, `ty: { t: 'Text', u: 'Integer' }` on erlang: a `ty` naming a value the reply doesn't
hold.

Expect: a return that leaves out a slot of its declared shape is a compile error naming the function
and the slot, positional and named, every return path checked. A compile-error test for each.

## Closed (2026-12-29)

Merged into `a-value-that-doesn-t-fit-its-written-type-compiles`.
