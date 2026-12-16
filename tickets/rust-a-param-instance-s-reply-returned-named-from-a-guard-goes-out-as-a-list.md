---
created: 2026-12-15
---
# Rust: a param's instance read, returned named from a guard, goes out as a list

Found by the reply-shape report's guard rows, probing
`a-several-values-reply-in-a-named-field-is-refused-with-one-error-everywhere`. Rust only, on
`main` (e9d0d8c2) as on that branch.

```brevity
Box = *(n Integer, @label: Text) -> {
  @get = { return 2 }
}

@f_shape = (bx Box) -> {
  if (1 < 2) {
    return k: bx.get()
  }
  return k: bx.get()
}
```

Called with `Box(1, label: "y")`: rust replies `re: { k: [2] }`, `ty: { k: 'Integer' }`. Want
`re: { k: 2 }`, `ty: { k: 'Integer' }`, as js and erlang reply. The fall-through `return` and the
same `return` as a handler's only statement are right on rust: only the guarded one keeps the
call's reply packed. Same for `bx.label` (`k: ["y"]`).

The report's rows `a param of a class | named | guard` and `a param of a class, its published
param | named | guard` (`npm run report:shapes -- rust`). Test: the case above, runtime, every
target.

## Fixed by `typed-tree-codegen-reads-only-ty` (2026-12-15)

Its branch replies `k: 2` and `k: "y"` on rust, with this ticket's case a runtime test on every
target (`__tests__/classes/instance_replies.test.js`, failing on `main`'s rust). Done when that
ticket lands.
