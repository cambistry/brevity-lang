---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-remote-call-as-a-lambda-s-reply-field-isn-t-awaited
---
# A remote call as a lambda's reply field isn't awaited

Found probing `rust-a-remote-call-replying-a-float-as-a-reply-s-field-doesn-t-build`
(2026-12-18). On `main` 2bfac507.

```brevity
use Svc = "/s" as {
  float () -> (Float)
}
@lambda = {
  f = () -> { return r: Svc.float() }
  return f()
}
```

Sent `re: 2.5, ty: 'Float'` for the call: erlang replies `re: { r: 2.5 }`; js replies
`re: { r: {} }`, the call not awaited; rust doesn't build (`expected f64, found Value`, the call's
raw reply inside `bv_float_value(…)`). In a handler the same field is bound before the reply
(`bindActorCalls`, src/as_check.js); in a lambda only a reply of one whole call is
(`lambdaDepth > 0 && !(sole && whole && boundAt.at(-1))`).

Want: `re: { r: 2.5 }`, `ty: { r: 'Float' }` on every target. A test beside
`types/type_coercion.test.js`'s "a remote call replying a Float, as a reply's field".

## Done

- **src/as_check.js `bindActorCalls`:** in a lambda bound to a name, a reply field's call on
  another actor (a `DotCallExpr`) is bound before the reply, as a handler's is; it bound only a
  reply of one whole call. A field read (`b.label`, an instance's published param) is as it was:
  binding it too broke rust's inlined lambda (`lamParam`, `__tests__/classes/instance_replies.test.js`,
  `ex: error`), caught readying. A lambda given in a slot (a map's) is as it was.
- **js** (src/codegen/javascript/statements.js, a function body's `Assign`): a bind of a call on
  another actor (`DotCallExpr`) waits for its reply's one value, as a body's bind does; it fell to
  a bare `genExpr`, the promise itself.
- **rust** (src/codegen/rust/statements.js, the inliner's `Assign`): such a bind takes the reply's
  one value as the name's typed-tree type, as the `TypedAssign` beside it does; it held the raw
  reply, which the field read as an `f64`.

Test: `__tests__/types/type_coercion.test.js`, "a remote call as a reply's field in a lambda, and
two", every target: `{ r: 2.5 }`, and `{ i: 3, t: 'x' }` for two fields.

### Probed

| Shape, in a lambda bound to a name | `main` js / erlang / rust | branch, every target |
|---|---|---|
| the ticket's: `return r: Svc.float()` | `{ r: {} }` / `{ r: 2.5 }` / doesn't build | `{ r: 2.5 }`, `ty: { r: 'Float' }` |
| two fields, `return i: Svc.int(), t: Svc.text()` | not probed on main | `{ i: 3, t: 'x' }` |
| a reply of one call, `return Svc.float()` (existing) | works | unchanged |
| the handler forms beside them (the file's tests) | work | unchanged |
| an instance's field read in a lambda, `w = () -> b.label` (instance_replies) | works | unchanged |
