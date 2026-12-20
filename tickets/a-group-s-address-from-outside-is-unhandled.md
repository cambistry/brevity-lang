---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-group-s-address-from-outside-is-unhandled
---
# An overload's address, sent to from outside, is unhandled

Found working `an-overload-that-reads-its-function-s-names-is-no-value`; the same on `main`
(2bfac507).

```brevity
@rep = {
  g = ((x Integer) -> x - 1, else -> -1)
  return &g
}
```

`rep` replies `#<:rep:@0>`; a request to it (`to: ':rep:@0'`, `op: { '@0': 7 }`) is
`ex: { '~__clauses0': 'unhandled' }` on js and erlang, `ex: { '@0': 'unhandled' }` on rust: the
address names the lifted overload, a private function, which a message from outside never reaches.
A lambda's address answers the same request (`functions/lambda_value.test.js`).

Want: an overload's address answers as a lambda's does, with a test on every target.

## Done

- An overload bound in a body is lifted to a private function (`__clausesN`), and each target
  refused a request from outside to a private function. A request that reaches one at a function
  value's address (`:rep:@0`) passes that guard, as a lambda's arm does: js
  (`src/codegen/javascript/classes.js`, `_toFnValue`), erlang (`src/codegen/erlang/program.js`, the
  private clause re-dispatches it as `__self`), rust (`src/codegen/rust/handlers.js`,
  `bv_to_fn_value` in `src/codegen/rust/program.js`).
- A private function's own address (`:~helper`, in each target's table to pass it down,
  `ownFnArms`) isn't a function value's: it doesn't pass. Whether it should answer from outside is
  `a-handed-out-private-function-called-from-outside-the-file-is-unhandled`'s open question; this
  ticket leaves each target as it was.
- `__tests__/functions/lambda_value.test.js`: "a request to an overload's address reaches its
  clauses": `@rep` with an Integer and a Text arg, and `@overloadCaptures`' value, its captured
  name read; every target.

### Probed

Run on js, erlang and rust, from outside (`fr: 't'`); main is `81e3ba5e3`. Where the three agree,
one row.

| Shape | main | branch |
|---|---|---|
| overload's address, Integer arg | js, erlang `ex: { '~__clauses0': 'unhandled' }`; rust `ex: { '@0': 'unhandled' }` | `re: 6, ty: 'Integer'` |
| the same, Text arg (`else` clause) | the same | `re: -1` |
| the same, no arg | the same | `re: -1` |
| an overload of named-param clauses, `{ '@0': { x: 3 } }` | js, erlang `ex: { '~__clauses1': 'unhandled' }`; rust `ex: { '@0': 'unhandled' }` | `re: 6` |
| a captured name's overload (`@overloadCaptures`) | unhandled | `re: 15` (test) |
| a lambda's address (`:lam:g`) | `re: 5` | `re: 5` |
| a private function's own address (`:~helper`) | js unhandled; erlang, rust `re: 101` | the same as main |
| a private function by name, no `to` | unhandled | unhandled |
| the lifted overload's op by name, no `to` | unhandled | unhandled |
| an instance's overload at its root path (`:~Box:1:mk:@0`) | `re: 6`: the file's `@0` arm (`@lam`'s `g`) | the same: filed, `a-request-to-an-instance-s-function-value-runs-the-file-s-lambda` |
| that value replied out of the file | js fn-typed; erlang, rust `ty: 'Text'` | the same: filed, `an-instance-s-function-value-replied-out-of-the-file-is-text-on-erlang-and-rust` |

Not probed: an overload whose clauses write (`__clausesN!`), `$sub` to an overload's address.
