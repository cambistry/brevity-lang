---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-bound-again-in-a-body-compiles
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

## Done

`checkFunctionRebinds` (src/validate.js): in each run of statements, a name whose bind's value is
a lambda, `&f`, a function address or typed as a function (a group of clauses), or a class
(`ActorValue`) or a term's name, is refused when it's bound again: "'g' is bound to a function,
which is never bound again (line 5): bind a new name". A clause added with `<<` (its value
`overloadMode`) isn't a bind. For the line, the parser's `assign` and `typedAssign` are
`located`, as names, calls and replies already are (src/parser.js): a bind's node keeps the
line it was read on.

Tests: `__tests__/functions/function_bound_again.test.js`, every target: a lambda bound again to
a lambda and to a value, `&f` in a function's body, in a lambda's body, a class and a term bound
to a local, and `<<` plus a value's rebind compiling.

### Probed

js / erlang / rust compile, `main` (a87d98fb) beside the branch; validation is shared.

| Shape | `main` | branch |
|---|---|---|
| the ticket's: `g = () -> 5`, `h = &g`, `g = () -> 6` (js replied `55`) | compiles | refused, line 4 of the probe |
| `g = () -> 5`, `g = 6` | compiles | refused |
| `k = Box`, `k = Box` | compiles | refused |
| `m = T` (a term), `m = 5` | compiles | refused |
| `h = &f`, `h = &f` | compiles | refused |
| `f (…) = ()`, `f << …`; `a = 1`, `a = 2` | compiles | compiles |
| file level: a function, a class, a term defined twice | its duplicate errors | unchanged |
