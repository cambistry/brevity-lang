---
created: 2026-12-18
---
# A call of a function taken from a List has no type

Found working `rust-a-function-in-a-list-of-mixed-types-is-tagged-text`; the same on `main`
(11e08511).

```brevity
f = (x Integer) -> x * 2
@called = (n Integer) -> {
  xs = [&f, &f]
  g = List.at(xs, 1)
  r Integer = g(n)
  return r
}
```

"No type for this FunctionCallExpr (line 5)". `xs` is a `List[(Integer) -> (Integer)]`; `List.at`
of it is the function or null, and a call of `g` isn't typed from that.

Want: a call of a function value taken from a List typed by its signature (null ruled out first
if `List.at` gives `T | null`), called on every target, with a runtime test.
