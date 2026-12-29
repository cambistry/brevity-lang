---
created: 2026-12-07
---
# Fix: an `Anything` replied through a function doesn't stay an `Anything`

Found on `a-bind-of-a-value-nothing-types-is-a-compile-error`, which refuses a bind whose value
nothing types, keeping an `Anything` untyped.

Problem: a function's own untyped param replied as it is counts as an `Anything` (`id = (x) -> x`,
`r = id(n)` is kept), but one taken from an `Anything` isn't followed further:

```brevity
two = () -> { return 1, 2, extra: 3 }
exact = (g Function) -> {
  a, b = g()          \ a call of a `Function`: its reply is an Anything
  return b
}
@exact = {
  x = exact(&two)     \ refused: 'x' needs a type; expect it compiles
  return result: x
}
```

`__tests__/destructure/positional_count.test.js` writes `x Integer` for now.

Expect: a value that is an `Anything` (a `Function`'s reply, a name taken from one) keeps being one
through a reply, so a bind of it is kept untyped as any `Anything` is.
