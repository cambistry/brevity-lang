---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-a-guard-in-a-handler-of-a-union-param-reads-an-undefined-name
---
# js: a guard in a handler of a union param reads an undefined name

Found on `a-float-is-written-4e0-and-a-number-keeps-its-kind-in-a-union-slot`; the same on `main`.
A handler whose param is a union and whose body has a guard replies `error` on js; erlang and
rust answer it:

```brevity
@guard = (x Integer | Float) -> {
  if (x > 100) { return x }
  return x
}
```

`{ op: { guard: 4 }, ty: 'Float' }`: js `ex: { guard: 'error' }`; erlang and rust `re: 4,
ty: 'Float'`. The dispatcher tags the reply by the param's kind with
`_bvTyOf(x__1, [["Integer","Integer"],["Float","Float"]])`, but in the dispatcher the param is
`x` (the function body's name, `x__1`, isn't in scope): a ReferenceError.

Want: the reply tagged by the value that function returned, on js as on erlang and rust; a runtime
test on every target, a guard's branch and the tail.

## Done

- js (src/codegen/javascript/classes.js): a handler whose body leaves early runs as its own
  method (`#…Fn`), and each early return carries its tag (`pathTag`); the tail didn't, so the
  dispatcher computed the tail's tag from the body's names (`x__1`), out of its scope. The tail
  carries its tag too, and the dispatcher computes its own only where the function brings none.
- Test: `__tests__/types/union_param_guard.test.js`, every target: the guard's reply and the
  tail's for an Integer and a Float, positional and named.

### Probed

js, erlang and rust, `main` (6810718d) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| handler, the tail, a Float | js `ex: error`; erlang, rust `4`, `Float` | `4`, `Float`, all three |
| handler, the guard, an Integer | js `ex: error`; erlang, rust `200`, `Integer` | `200`, `Integer`, all three |
| named replies (`big:`/`small:`) | js `ex: error`; erlang, rust `{ small: 4 }`, `{ small: 'Float' }` | the same, all three |
| a class's function of the same shape, called and bound `r Integer \| Float` | js `ex: error`; erlang, rust right | `4` `Float`, `200` `Integer`, all three |

Not probed: a guard returning a field of a term typed by a union.
