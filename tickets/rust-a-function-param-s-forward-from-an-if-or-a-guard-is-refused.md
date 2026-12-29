---
created: 2026-12-29
---
# Fix: rust refuses a function param's forward from an `if` or a guard

From the fourth review of `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`
(its step 3). The same on `main` (65bd5e8d3) and that branch.

```brevity
st = (x Integer) -> { return x, k: x }
rg = (f (Integer) -> (Integer, k: Integer), c Boolean) -> { return ...if (c) f(1) else f(2) }
rg2 = (f (Integer) -> (Integer, k: Integer), c Boolean) -> {
  if (c) { return ...f(1) }
  return ...f(2)
}
@g3 = { return ...rg(&st, true) }
@g4 = { return ...rg2(&st, true) }
```

js and erlang reply `re: [1, { k: 1 }], ty: ['Integer', { k: 'Integer' }]` to each. Rust refuses
the file at codegen: `An if block can't hold a Return statement`.

Expect: the same reply on rust, with a runtime test on every target.

## Closed (2026-12-29)

Merged into `rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies`.
