---
created: 2026-12-20
---
# js: a private function's rest tuple, bound to a name, goes out as its pack

Found working `a-private-function-s-rest-param-refuses-named-args` (2026-12-20), on `main`
(165220cf9) with positional args, and on that branch with named ones too.

```brevity
allOf = (...ys) -> { return ys }
@b2 = (x Integer) -> {
  v = allOf(x, "y")
  return v
}
@b1 = (x Integer) -> {
  v = allOf(x, k: "y")
  return v
}
```

Problem: on js, `b2(5)` replies the runtime's arg pack, `re: [{ positional: [5, "y"], named: {},
positional_types: null, named_types: null }]`, its `ty` one level too deep. Erlang and rust reply
`re: [5, "y"], ty: ['Integer', 'Text']`. Returned directly (`return allOf(x, "y")`) it's right on
every target (`rest_param_whole.test.js`, "a private function's, its call replied").

The bind's value is `BvObject.pack(#_selfRead(…))`. The reply comes back as one value, the rest's
Tuple, tagged by its shape (`[['Integer', 'Text']]`), and `byTy` keeps it as one positional value
inside a new pack. `_bv_out` unpacks the outer pack only. Unpacking a lone packed Tuple tagged by
its shape in `byTy` breaks `viaFnWithOther` (a Tuple beside another value stays one value), so the
bind is the place: a value that is a call takes the call's tuple
(notes/every-name-is-typed-2026-12-08.md).

Want: `b2(5)` replies `re: [5, 'y'], ty: ['Integer', 'Text']` and `b1(5)` replies
`re: [5, { k: 'y' }], ty: ['Integer', { k: 'Text' }]`, on every target, in
`__tests__/functions/rest_param_whole.test.js`.
