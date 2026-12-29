---
created: 2026-12-23
---
# Fix: A capturing lambda in an indexed call errors on js

Found reviewing `the-lowered-tree-names-each-function-value-s-arm` (2026-12-23), on `main`
(ff2e2e0ad) and the branch alike.

Problem:

```brevity
@idx = {
  n = 4
  return List.map([1], (y Integer) -> y + n)[0]   \ replies {"ex":{"idx":"error"}}; expect 5
}
```

- Without the capture it replies `5`: `List.map([1], (y Integer) -> y + 4)[0]`.
- Bound first, it replies `5`: `xs = List.map([1], (y Integer) -> y + n); return xs[0]`.
- Only js was probed. erlang and rust not checked.

## Expect

`@idx` replies `5` on js, erlang and rust, with a runtime test beside the subscript tests.

## Closed (2026-12-29)

Merged into `two-function-values-share-an-address-or-have-none`.
