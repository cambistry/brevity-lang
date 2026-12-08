---
created: 2026-12-08
---
# Rust: a recursive local function's body should generate a destructure

A local function that calls itself is generated as a nested Rust `fn` (`genRecursiveFnDef`,
src/codegen/rust/expressions.js), which generates binds and its reply. Any other statement is a
compile error on rust (`rust: a 'DestructureAssign' in recursive function 'f' has no generation`),
from `rust-inliners-drop-statements-they-don-t-generate`; before, it was dropped. js and erlang
run it.

```brevity
two = () -> (1, 2)
@fact = (n Integer) -> {
  f = (k Integer) : Integer -> {
    a, b = two()
    return if (k <= 1) b else k * f(k - 1)
  }
  r Integer = f(n)
  return r
}
```

The nested `fn` has no `self`, so a call to another of the actor's functions from it (`two()`)
has no path yet either: the destructure needs that first.
