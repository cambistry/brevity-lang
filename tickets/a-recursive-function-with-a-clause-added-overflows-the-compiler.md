---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-recursive-function-with-a-clause-added-overflows-the-compiler
---
# A recursive function with a clause added overflows the compiler

Found working `an-overload-is-extended-only-before-it-s-referenced` (2026-12-19), on `main`
(a87d98fb), every target:

```brevity
g = (n Integer) -> if (n > 0) g(n - 1) else 0
g << (s Text) -> 1
@go = () -> g(3)
```

Compiling throws `Maximum call stack size exceeded`. Without the `<<` clause it compiles. A clause
calling the overload it's in is no reference before the extension (it calls the whole overload
when it runs), so this should compile under that ticket's rule too.

## Want

- The program compiles and `go` replies `0` on every target; `g("a")` replies `1`.

## Done

- `src/typing.js`: an overloaded call typed each clause's whole signature from a copy of the clause
  (`{ ...f, params }`), so `fnReply`'s recursion guard (keyed on the function) never saw a clause
  calling its own overload. Clauses are now picked by their params alone (`paramsShape`,
  `reachedSigs`), and only the clauses reached are walked for their replies, on the clause itself:
  a clause calling the other one (`count << (s Text) -> count(Text.size(s))`) types too.
- `src/validate.js` `argFit`: picking the clauses a forwarded call reaches (`return k(n - 1)` in a
  clause's guard body), an arg this body's names don't reach (`n`, the clause's param) takes its
  type as typed where it's written; it was "maybe" for every clause, so the call joined both
  clauses' replies.
- `__tests__/functions/overload_recursion.test.js`: a local function, a public one, a class's, a
  clause calling the other, a guard body with clauses of two reply types; every target.

### Probed

Compiled on js, erlang and rust (the same on all three); main is `bc61bdc3`.

| Shape | main | branch |
|---|---|---|
| the ticket's `g`, `g(3)` and `g("a")` | stack overflow | compiles, runs: 0, 1 |
| block body with a guard | stack overflow | compiles, runs |
| a clause calling the other clause | stack overflow | compiles, runs: 4 |
| both clauses recursive | stack overflow | compiles |
| a public handler | stack overflow | compiles, runs: 4, 5 |
| a class's function | stack overflow | compiles, runs: 7, 8 |
| a typed bind of the call | stack overflow | compiles |
| clauses of two reply types, `x Text = g("a")` | stack overflow | compiles, runs |
| `x Text = g(3)` (the Integer clause) | stack overflow | refused: it can return Integer |
| a rest clause `(s Text, ...more Integer)` | stack overflow | compiles; `List.size(more)` is `1` on js, erlang errors: `a-rest-param-after-another-param-doesn-t-build-on-erlang` (in Review) |
| a non-recursive overload | compiles | compiles |
| mutual recursion through another function | compiles | compiles |

Not probed: an overload of lambdas in a tuple (`g = (… , …)`) calling itself.
