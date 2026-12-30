---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-anything-replied-through-a-function-stays-an-anything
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

## Done

On `t/a-dynamic-value-is-read-by-what-it-is`, this child's commit: a test only. `main` (45ea535e2)
already keeps it.

The ticket's example now stops a step earlier, by a later rule: `a, b = g()` of a `Function`'s
reply asks for its names' types (`'a' needs a type: nothing gives its slot one`,
notes/every-name-is-typed-2026-12-08.md). Written `a Integer, b Anything = g()`, the bind
`x = exact(&two)` compiles untyped, and `pass(exact(&two))` through a second function too; each
replies tagged by what it holds, on every target.

`__tests__/destructure/positional_count.test.js`'s `exact` takes a typed `g` now
(`() -> (Integer, Integer, extra: Integer)`), so its `x Integer` is the reply's own type, no stand-in.

Tests: `__tests__/values/anything_replied_through_a_function.test.js`, every target.
