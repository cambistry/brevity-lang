---
created: 2026-12-16
---
# js: a tuple holding a Text, through a file-level `Anything` param, replies bracketed

Found by the review probe of `typed-tree-rust-values-describe-themselves`. The same on `main`.
`pairThrough` (`id((head: 1, tail: 2))`, `__tests__/values/values_describe_themselves.test.js`)
replies right on js; a tuple with a Text in it doesn't.

```brevity
id = (x Anything) -> x
@tuple = { return id((a: 1, b: "x")) }
```

| op | js | erlang, rust | wants |
|---|---|---|---|
| `tuple` | `re: [{ a: 1, b: 'x' }], ty: [[{ a: 'Integer', b: 'Text' }]]` | right | `re: { a: 1, b: 'x' }, ty: { a: 'Integer', b: 'Text' }` |

A reply collapses: one value bracketed is malformed (memory/checking_claims.md).

## Work

- js replies as wanted, by the general path (a tuple held by an `Anything` slot, whatever its
  values' kinds); with `js-a-tuple-through-a-lambda-s-or-an-instance-s-anything-param-replies-wrongly`
  if one fix serves both.
- A row in `__tests__/values/values_describe_themselves.test.js`, every target.
