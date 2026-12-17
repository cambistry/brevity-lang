---
created: 2026-12-17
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
