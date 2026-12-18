---
created: 2026-12-18
---
# A function bound again in a body compiles

Decided (the user, 2026-12-18): a name bound to a function or a constructor is never bound again;
binding it again doesn't compile. Adding a clause to an overload (`g << …`) is not binding it
again (but see `an-overload-is-extended-only-before-it-s-referenced`).

At file level this holds: a function bound twice is "Duplicate definition of 'g'", a class
"Class 'K' is declared more than once", a term "Duplicate type declaration". In a body it
doesn't, on js, erlang and rust (`main` 2bfac507):

```brevity
@go = {
  g = () -> 5
  h = &g
  g = () -> 6
  return h() * 10 + g()
}
```

compiles, and js replies `55`: the second binding is silently ignored (`g()` still answers 5).
`g = () -> 5`, then `g = 6`, compiles too.

## Want

- In a body, a handler's, a function's and a lambda's, a name bound to a function (a lambda,
  `&f`, a group of clauses) or to a constructor is never bound again: a compile error naming the
  name and the line, whatever the new value is.
- A compile-error test for each shape: a function bound to a function, to a value, and a
  constructor's name (a class or term bound to a local) bound again.
