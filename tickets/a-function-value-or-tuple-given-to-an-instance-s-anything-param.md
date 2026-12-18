---
created: 2026-12-16
---
# A function value or a Tuple given to an instance's `Anything` param loses what it is

Found by the review probe of `typed-tree-rust-values-describe-themselves` (the deferred path).
The same on `main`. Probed launched (`...`); a direct call builds its args the same way.

```brevity
Box2 = *{
  n *Anything = 0
  @put. = (x Anything) -> { n <- x }
  @get = { return n }
}
g = (k Integer) -> k + 1
@dFn = {
  b = Box2()
  b.put(&g)...
  return b.get()
}
@dTuple = {
  b = Box2()
  b.put((a: 1, b: "x"))...
  return b.get()
}
```

| op | js | erlang | rust | wants |
|---|---|---|---|---|
| `dFn` | right | `re: '~g', ty: 'Text'` | `re: '~g', ty: 'Text'` | `re: '#<:~g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }]` |
| `dTuple` | `ty: {}` (`js-a-tuple-through-a-lambda-s-or-an-instance-s-anything-param-replies-wrongly`) | right | `re: null, ty: 'null'` | `re: { a: 1, b: 'x' }, ty: { a: 'Integer', b: 'Text' }` |

On rust, an instance call's args are built without what an own call's get where the param is
`Anything` or a union (`rustDynArg`, `TupleAsValue`): `&g` goes as its label `Value::String("~g")`,
and the Tuple as a plain object, which `bv_call_in` takes for the call's named args.

## Work

- An instance call's arg to an `Anything` or union param held as what it is, as an own call's:
  a function value its address and signature (as it's called back from the instance, through
  `bv_fn_down`), a Tuple held as one. Erlang's function value the same.
- Rows in `__tests__/values/values_describe_themselves.test.js`, every target: launched and
  called directly.

## Blocked

Waits on two tickets, each half of this one built on another:
- `js-a-tuple-through-a-lambda-s-or-an-instance-s-anything-param-replies-wrongly` (Queued): js
  tags the Tuple `ty: {}`; this ticket's test of the Tuple, every target, needs it.
- `rust-a-function-in-a-list-of-mixed-types-is-tagged-text` (Review): on its branch a function
  reference is its address on erlang and rust; on `main` it goes as the op `~g`.

Probed (2026-12-18), the ticket's shape (its `b.put(…)` written `b.put(…)...` launched, `put.`
being silent; and a direct call through `@keep! = (x Anything) -> { n <- x }`), both ways alike:

| | `main` (2bfac507) | that branch |
|---|---|---|
| `&g`, js | `#<:~g>`, its `%f` tag | the same |
| `&g`, erlang and rust | `re: '~g', ty: 'Text'` | `re: '#<:~g>'` (escaped), `ty: 'Text'`: an address, held as Text |
| the Tuple, js | `ty: {}` | the same |
| the Tuple, erlang | right | right |
| the Tuple, rust | `re: null, ty: 'null'` | the same |

Next, once both land: an instance call's arg to an `Anything` or union param held as what it is,
as an own call's (erlang `erlDynArgs`, rust `rustDynArg`, `TupleAsValue`): a function value its
address and signature (`bv_dyn`), a Tuple held as one; the rows in
`values/values_describe_themselves.test.js`, every target, launched and direct; the Probed table;
the full suite.

Also (2026-12-18): `js-a-tuple-through-a-lambda-s-or-an-instance-s-anything-param-replies-wrongly`
(its branch) fixes js's half of the Tuple (`bx.pass((head: 1, tail: 2))` right on js and erlang),
and rust's Tuple given through a function value and to an inlined lambda's `Anything` param;
rust's instance call is still `re: null` there, this ticket's. Its row,
`@pairCls = { return bx.pass((head: 1, tail: 2)) }` (`Box` declares `@pass = (x Anything) -> x`),
goes in `values/values_describe_themselves.test.js` with this ticket's work.
