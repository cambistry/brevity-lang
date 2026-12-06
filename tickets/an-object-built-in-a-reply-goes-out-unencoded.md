---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-object-built-in-a-reply-goes-out-unencoded
---
# An Object built in a reply goes out unencoded

```brevity
@f = (k Integer) -> Object(k, b: k + 1)
@g = (k Integer) -> {
  o = Object(k, b: k + 1)
  o
}
```

On js, `f(4)` replies `re: [{ named: { b: 5 }, named_types: { b: null }, positional: [4],
positional_types: [null] }]` with no `ty`, and `g(4)` the same with `ty: ['Object']`: the
runtime's Object, not its wire form. A cell's Object (`o *Object = Object(1, k: 2)`, `return o`)
goes out as `re: [[1, { k: 2 }]], ty: ['Object']` (`__tests__/cam_test/get.test.js`).
erlang and rust not checked. Met in `a-bind-evaluates-to-its-left-hand-side`.
