---
created: 2026-12-20
---
# Add a test: a rest tuple of named args, bound to a name

Follow-up of `js-a-private-function-s-rest-tuple-bound-to-a-name-goes-out-as-its-pack`
(2026-12-20), which names the named-arg case too:

```brevity
allOf = (...ys) -> { return ys }
@b1 = (x Integer) -> {
  v = allOf(x, k: "y")
  return v
}
```

Today: that branch makes the bind take the call's tuple; named args to a lone rest are
`a-private-function-s-rest-param-refuses-named-args`'s (both in Review). On `main` (165220cf9)
`b1` is refused ("'allOf()' call doesn't match any function signature").

Expect: once both have landed, `b1(5)` replies `re: [5, { k: 'y' }], ty: ['Integer', { k: 'Text' }]`
on every target, a step of "a call's reply bound to a name" in
`__tests__/functions/rest_param_whole.test.js`.
