---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-value-or-tuple-given-to-an-instance-s-anything-param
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

## Done

On `t/a-function-value-or-tuple-given-to-an-instance-s-anything-param`, from `main` e3078268 (both tickets it waited on landed).

- An instance call's args were built without regard to the class's function called: a function
  value went as its address alone (tagged Text where it's held), a Tuple, on rust, as a plain
  object, which the call took for its named args. Each positional given to a param of Anything
  or a union is held as what it is, as an own call's is: a function value its address and
  signature, a Tuple whole (rust `TupleAsValue`).
  - Erlang: `erlInstanceCallArg` (src/codegen/erlang/expressions.js), from `erlDynArgs` split to
    take any function's declaration; the three instance-call sites use it.
  - Rust: `rustInstanceDynArg` in `instancePayload` (src/codegen/rust/expressions.js); the two
    statement-form instance calls build their args with `instancePayload` (they had copies of it,
    src/codegen/rust/statements.js).
- Tests, `values/values_describe_themselves.test.js`, "a function value and a Tuple given to an
  instance's Anything param: launched, called, bound; replied back": with `@pairCls`; every
  target.

### Probed

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `b.put(&g)...`, then `b.get()` (ticket) | right / `#<:~g>` as Text / the same | `#<:~g>`, its `%f` tag |
| `b.put((a: 1, b: "x"))...` (ticket) | right / right / `re: null` | `{ a: 1, b: 'x' }` |
| `b.keep!(&g)`, called | as the launched | right |
| `b.keep!((a: 1, b: "x"))`, called | as the launched | right |
| `r = b.keep!(&g)`, bound | right / Text / Text | right |
| the Tuple in a lambda | right / right / `null` | right |
| the Tuple in a class's function | right, all | right |
| `bx.pass((head: 1, tail: 2))` | right, all | right |
