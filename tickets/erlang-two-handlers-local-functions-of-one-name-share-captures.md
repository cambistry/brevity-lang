---
created: 2026-12-08
---
# Erlang: two handlers' local functions of one name share captures

Found on `rust-a-recursive-local-function-s-destructure-has-no-generation`.

```brevity
two = () -> (1, 2)
@fact = (n Integer) -> {
  f = (k Integer) : Integer -> {
    a, b = two()
    return if (k <= 1) b else k * f(k - 1)
  }
  r Integer = f(n)
  return r
}
@captures = (n Integer) -> {
  low Integer = 3
  f = (k Integer) : Integer -> if (k <= 1) low else k * f(k - 1)
  r Integer = f(n)
  return r
}
```

Erlang doesn't compile it: `variable 'Low' is unbound`. `@fact`'s call of its `f` stores the
capture of `@captures`'s `f` (`put('_cap__lambda_2_low', Low)`), a name `@fact` doesn't bind: a
local function's captures are found by its name alone, across handlers. Named `g` in `@captures`,
both run. Js and rust run it as written.

Want: a local function's captures are its own handler's. Tests: the case above on every target.
