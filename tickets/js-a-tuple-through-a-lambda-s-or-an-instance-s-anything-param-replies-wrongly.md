---
created: 2026-12-16
---
# js: a tuple through a lambda's or an instance's `Anything` param replies wrongly

Follow-up of `typed-tree-js-values-describe-themselves`, whose send-back's point 2 fixed a tuple
through a file-level function's `Anything` param (`id((head: 1, tail: 2))`, row `pairThrough`).
The same tuple through a lambda's or an instance's still fails on js; erlang replies both right.
Both wrong on `main` too.

```brevity
Box = *{
  @pass = (x Anything) -> x
}
bx = Box()
@pairLam = {
  f = (x Anything) -> x
  return f((head: 1, tail: 2))
}
@pairCls = { return bx.pass((head: 1, tail: 2)) }
```

| op | js | erlang | wants |
|---|---|---|---|
| `pairLam` | `ex: { pairLam: "'value': the destructure got 0 values for 1" }` | right | `re: { head: 1, tail: 2 }, ty: { head: 'Integer', tail: 'Integer' }` |
| `pairCls` | `re: { head: 1, tail: 2 }, ty: {}` | right | the same |

## Work

- js replies both as wanted; the general path, a tuple held by an `Anything` slot and replied,
  in each place a function can stand (a class's function, a lambda, a local function).
- Rows in `__tests__/values/values_describe_themselves.test.js`, every target.
