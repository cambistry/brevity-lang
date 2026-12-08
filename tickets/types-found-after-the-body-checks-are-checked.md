---
created: 2026-12-08
---
# Types found after the body checks are checked

Follow-up of `a-lambda-s-param-takes-its-type-from-where-it-s-passed` and
`a-destructure-s-names-take-their-reply-slots-types` (both in Review).

Both type names once every call is typed (src/validate.js `typeLambdaParams`, and
`destructureSlots` from `refuseUntypedBinds`), which is after `validateActor` has checked the
bodies. So the type reaches the reply's `ty` and the codegen, but a check in the body doesn't
see it:

```brevity
Box = *(n Integer) -> { @get = () -> result: n }
@go = {
  b = Box(1)
  :result = b.get()
  t Text = result
  return t
}
```

compiles; `t Text = result` should be "Cannot bind 't Text' to 'result', which is Integer". The
same for a `sub` handler's param typed from a dependency's document or an instance's class, and
an `over`/`reduce` lambda's param whose collection a call gave.

Want: the body checks see those types: the checks run once calls are typed, or the call types
are known when the bodies are checked. Tests: the case above, a `sub` on an instance's function
(`sub c.pub, (v) -> { t Text = v }`), an `over` of a call's List.
