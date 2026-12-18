---
created: 2026-12-18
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
