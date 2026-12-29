---
created: 2026-12-23
---
# Fix: `declared` marks the checks' own binds, which have no written type

Expect: the bind contract (src/tree_contract.js, `__tests__/front/bind.test.js`) has `declared` only
where a type is written in the source.

Problem: `src/as_check.js` breaks it on `main` and on
`no-tuple-in-the-typer-codegen-runtimes-or-wire` alike: `typedAssign` marks every bind it writes
`declared: true`, typed from its value or not. So the checks' own binds (`asraw1_r`, a call's reply
bound to be taken apart) and the items of a destructure typed from a call's reply print as declared:

```brevity
two = () -> { return 1, k: "a" }
@go = {
  a, :k = two()      // prints 'a Integer declared', 'k Text declared': wrong, nothing wrote them
  return a, k
}
```

`no-tuple-…` already mends the two it rewrote (a spread bind's rest, `...o = q`, and a merge,
`...m = (...r, j: 3)`: `typeInferred`) and pins the rest's current, wrong print in
`bind.test.js` ("a bind the checks write").

## Done when

- `typedAssign` marks `typeInferred` unless a type was written; what reads `declared` there to mean
  "typed" reads `typedBind`.
- `bind.test.js` prints the destructure's items and the checks' binds without `declared`.

## Closed (2026-12-29)

Merged into `a-bind-or-a-param-carries-a-type-nobody-wrote`.
