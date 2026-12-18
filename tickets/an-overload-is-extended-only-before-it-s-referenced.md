---
created: 2026-12-18
---
# An overload is extended only before it's referenced

Decided (the user, 2026-12-18; notes/overload-extended-before-reference-2026-12-18.md): adding a
clause to an overload changes what the composite function does, so an overload may not be
extended after it's referenced in a scope. Compile error.

From `a-function-passed-to-another-file-actor-is-refused-unhandled`: a function value passed out
is the function as it stood where it was passed; a clause added after would change it under the
receiver. Today, on `main` (2bfac507), this compiles on js, erlang and rust:

```brevity
g = () -> 5
h = &g
g << (n Integer) -> n
@go = () -> h()
```

## Want

- A clause added (`g << …`) after any reference to `g` in the scope (a call, `&g`, passing it,
  a read of it) is a compile error naming the reference's line; at file level and in a body.
- Clauses added before any reference compile as they do.
- Compile-error tests for each kind of reference, and one that a later clause before any
  reference still works.
