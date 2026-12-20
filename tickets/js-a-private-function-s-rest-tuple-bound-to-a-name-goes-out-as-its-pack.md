---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-a-private-function-s-rest-tuple-bound-to-a-name-goes-out-as-its-pack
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

## Done

The bind is a Tuple bind (its type inferred from the call's reply), which keeps the call's reply
pack whole; the private function's reply is one value, the rest's Tuple, so the name held a pack
of that pack and replied it as one value.

- js: `BvObject.whole` (`preambles.js`), a reply whose one value is a Tuple taken as that Tuple,
  as the wire takes it (`_bv_reply_of`); used by a Tuple bind of a call in a body and in a branch
  (`statements.js`). Elsewhere (`return allOf(x, "y"), 1`, `viaFnWithOther`) a call's Tuple stays
  one value.
- Test: "a call's reply bound to a name", `__tests__/functions/rest_param_whole.test.js`, every
  target.
- `b1`, the named-arg case of the Want, needs `a-private-function-s-rest-param-refuses-named-args`
  (Review) as well: filed as `a-rest-tuple-of-named-args-bound-to-a-name-is-tested` (To Do).

### Probed

Run, each step alone, `main` (origin/main 165220cf9) beside the branch.

| shape, bound to `v` then `return v` | main js | main erlang / rust | branch js / erlang / rust |
|---|---|---|---|
| a private function's rest, `allOf(x, "y")` (the ticket's) | fails (the arg pack) | `[5, 'y']` | `[5, 'y']` |
| the same, `return v, 1` | fails | `[[5, 'y'], 1]` | `[[5, 'y'], 1]` |
| a handler's rest, `@hs(x, "y")` | fails | `[5, 'y']` | `[5, 'y']` |
| a class's function's, `Bx().all(1, "z")` | fails | `[1, 'z']` | `[1, 'z']` |
| in a branch (`if on { v = …; return v }`) | not run | not run | `[5, 'y']` |
| a lambda's rest, `f(x, "w")` | not run | not run | `[5, 'w']` |
| a call replying two values, `v = two(x)` | | | refused at compile, as a bind of two values is |
| replied directly, beside another value (existing steps) | pass | pass | pass |

Not probed: a typed bind (`v Tuple` isn't a type), a call through a function param.
