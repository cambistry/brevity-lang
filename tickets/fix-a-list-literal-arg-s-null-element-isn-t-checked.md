---
created: 2026-12-26
---
# Fix: a list literal arg's null element isn't checked against the param

Found reviewing `anything-excludes-null-and-anything-admits-it` (2026-12-26); on `main` before it.

Problem: both compile on js, erlang and rust:

```brevity
g = (xs List[Integer]) -> xs
@h = () -> g([1, null])
```

```brevity
g = (xs List[Anything]) -> xs
@h = () -> g([1, null])
```

A bind of the same literal is refused (`xs List[Integer] = [1, null]`: a `List[Integer]` holds no
null).

Expect: a list literal given as an arg is judged against the param's element as a bind's is, named
and positional, for a function's, a class's method's and a constructor's params. `front` tests.

Related: `a-list-bind-doesn-t-check-its-element-s-nullability` (a List value bound, not an arg
literal).

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `[1, null]` is refused for a `List[Integer]` and a `List[Anything]` param: positional and named, a function's, a class method's and a constructor's.
