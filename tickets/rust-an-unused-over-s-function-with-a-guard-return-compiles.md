---
created: 2026-12-28
---
# Fix: Rust refuses an unused `over`'s function with a guard `return`

From the third review of `a-body-s-trailing-statement-as-its-value-is-decided-once`, which fixed the
same on js and erlang.

Problem: rust refuses this in codegen:

```brevity
@go = {
  over([1, 2]) (a Integer) -> { if (a == 1) { return }; x = a }
  return 1
}
```

Expect: it compiles, as on js and erlang. An `over` standing as a statement (`unused`,
src/validate.js) runs its function for its effects; a bare `return` in it ends that element's run
(`continue`).

## Closed (2026-12-29)

Merged into `rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies`.
