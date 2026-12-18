---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-a-tuple-through-a-lambda-s-or-an-instance-s-anything-param-replies-wrongly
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

## Done

On `t/js-a-tuple-through-a-lambda-s-or-an-instance-s-anything-param-replies-wrongly`.

js:
- A call of anything (a union, `Anything`) as a reply's value is the reply as held
  (`BvObject.held`, as erlang's `bv_re_held_`): its one value, else the tuple it is, in its wire
  form with its tags beside it. It was `BvObject.one`, which fails on a tuple (`pairLam`).
- A file with a class sends replies through `#_wireOwn`, whose copies dropped a tuple's shape
  (`_ty`, not enumerable), so the reply wasn't collapsed: `id((head: 1, tail: 2))` replied
  `[{ head: 1, tail: 2 }]`, `ty: [[…]]`, wherever a class was declared (on `main` too, a file
  without a class right). Its copies keep it, as `_bv_out`'s do.
- A reply carrying one Tuple held packed (an instance's, in process) is its values when unpacked
  by its tags (`BvObject.byTy`): its fields were taken for the named values, so `pairCls`'s tag was
  `{}`.

rust (the tests need it):
- A Tuple given to a lambda inlined at its call is held as one value in an `Anything` param
  (`paramArg`: `TupleAsValue`), and one given through a function value goes as one value
  (the value-call path), not its entries, whose map was taken for named args.

Tests on every target, `values/values_describe_themselves.test.js`: a Tuple through a lambda's
`Anything` param, and a lambda's in a class's function, in a script that declares a class (so the
`id` row runs with one too).

The instance call (`bx.pass((head: 1, tail: 2))`) replies right on js and erlang here; rust's is
`a-function-value-or-tuple-given-to-an-instance-s-anything-param`'s Tuple half (named there), and
its test row goes there.

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `f = (x Anything) -> x`, `f((head: 1, tail: 2))` (ticket) | `ex: destructure` / right / not run | right, all |
| `bx.pass((head: 1, tail: 2))` (ticket) | `ty: {}` / right / `re: null` | right / right / `re: null` (the other ticket's) |
| `id((head: 1, tail: 2))`, a class in the file | `[{…}]`, `ty: [[…]]` / not run / not run | right, all |
| a lambda's in a class's function | not run | right, all |
| `f(7)` through the lambda | `7` | `7`, all |
