---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/types-found-after-the-body-checks-are-checked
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

## Done

On `t/types-found-after-the-body-checks-are-checked`.

- The body's check (`validateBody`) marks a typed bind of a name it has no type for yet, or only
  `Anything` (`lateCheck`); `checkLateNameBinds` (src/validate.js), run right after
  `refuseUntypedBinds`, walks each body with the types written on the tree by then (params, typed
  binds, an untyped bind's value's type, a destructure's items, a lambda's params) and checks each
  marked bind with `checkAnnotationValue`, the message as for a name typed in the body. Only the
  marked ones: binds later passes make (an `as` lowered, `__asarg0`) aren't judged again.
- A `sub` handler's body is checked whatever it subscribes to (`typeSlotLambdas`): one on another
  actor's member (`sub c.pub`) wasn't at all.
- Tests, `destructure/slot_types.test.js` ("a typed bind of a name typed once calls are"): the
  three refused, each of its own type compiling. Compile-time, run on every project.

### Probed

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| `t Text = result`, a destructured Integer item | every | compiles | refused |
| `t Text = v`, a `sub c.pub` handler's Integer param | every | compiles | refused |
| `t Text = x`, an `over(nums())` lambda's Integer param | every | compiles | refused |
| each bound as its own type | every | compiles | compiles |
| the js project's 7265 tests | js | pass | pass |

Not probed: a `reduce` lambda's params (typed by the same pass as `over`'s).
