---
created: 2026-12-08
---
# A lambda's param takes its type from where it's passed

Step 3 of `investigate-every-name-is-typed`'s sequence (its Decision, 2026-12-08). After
`a-function-s-params-are-written`.

A lambda written where it's passed takes its params' types from the param it's passed to: the
receiving function defines the interface. `List.map`, `List.filter` and the rest do it already.
Missing:

- `over` and `reduce` infer the element for the body but never record it on the param (6 test
  files, 3 in the board).
- A `sub` handler's params take the subscribed function's reply (8 test files).

Where nothing types such a param, it's a compile error at the param.
