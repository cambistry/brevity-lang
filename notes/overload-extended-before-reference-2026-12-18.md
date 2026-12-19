# An overload is extended only before it's referenced (2026-12-18)

Adds to `overloads-are-tuples-2026-12-15.md`.

## Decision (the user)

- **A clause is added to an overload (`g << …`) only before any reference to it in the scope.**
  After a call of `g`, `&g`, passing it, or any read of it, adding a clause is a compile error.
  At file level and in a body alike.
- **A name bound to a function or a constructor is never bound again.** Adding a clause isn't
  binding it again.

```brevity
g = () -> 5
h = &g
g << (n Integer) -> n      \ error: 'g' is referenced above (h = &g)
```

## Reasons

A clause changes what the composite function does. A reference before it would see one function,
and a reference after it another, under one name: what was passed (`S.f(&g)`) would change under
its receiver. With both rules, a function value is fixed where it's made, so a callback runs the
function that was passed (`a-function-passed-to-another-file-actor-is-refused-unhandled`).
