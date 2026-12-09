---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-recursive-local-function-s-destructure-has-no-generation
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

## Decisions

- A local function that calls itself is a lambda handler on rust, as one used as a value is
  (`genRustLiftedLambda`, src/codegen/rust/statements.js), holding its own value under its name.
  The handler has `self`, so its body is generated as any lambda's: a destructure, a call of an
  own function, a cell write, a capture of the body around it. The nested `fn`
  (`genRecursiveFnDef`) and its call sites go.

## Done

- Tests in `__tests__/functions/inlined_bodies.test.js`: the ticket's case, a capture, a cell
  write at each call; every target.
- Found: `erlang-two-handlers-local-functions-of-one-name-share-captures` (Exterminate).
- Left: `a-recursive-local-function-replying-several-values` (To Do), failing on rust and erlang.
