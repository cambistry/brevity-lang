---
created: 2026-12-29
children: an-if-whose-else-falls-through-after-a-returning-branch-replies-alike, a-call-line-inside-an-if-branch-is-taken-as-the-branch-s-value, js-a-lambda-s-launch-of-an-own-silent-function-never-runs, a-silent-function-s-early-return-runs-what-follows-on-erlang-and-rust, a-silent-function-s-lone-if-with-a-bare-return-compiles, a-recursive-local-function-replying-several-values, a-file-level-function-destructuring-its-own-recursive-call-never-replies, erlang-a-local-lambda-calling-itself-hangs, rust-an-unused-over-s-function-with-a-guard-return-compiles, rust-a-function-param-s-forward-from-an-if-or-a-guard-is-refused, rust-a-launch-in-an-over-s-lambda-has-no-code, rust-a-destructure-in-a-sort-s-or-a-reduce-s-function-is-refused
---
# A body should end alike on every target

Today: an early return, a fall-through, a guard before a bind and a launch in a lambda each run differently per target, or have no code on one.

Expect: where a body ends, and which lines are statements, is decided once in the front end, and each target emits it.

## Order

The front end and js first, then erlang and rust (the user, 2026-12-29). The children are to be
consolidated so: a front-end and js ticket, then one a target, about five bugs in each.

## Where each fails

`front` is the front end's to fix, for every target. From probes on `main` (65bd5e8d3) and the
tickets' own tables; `?` is not checked.

| Bug | Where |
|---|---|
| `an-if-whose-else-falls-through-after-a-returning-branch-replies-alike` | front |
| `a-call-line-inside-an-if-branch-is-taken-as-the-branch-s-value` | front |
| `js-a-lambda-s-launch-of-an-own-silent-function-never-runs` | js |
| `a-silent-function-s-early-return-runs-what-follows-on-erlang-and-rust` | erlang, rust |
| `a-silent-function-s-lone-if-with-a-bare-return-compiles` | erlang, rust |
| `a-recursive-local-function-replying-several-values` | erlang, rust |
| `a-file-level-function-destructuring-its-own-recursive-call-never-replies` | erlang, rust |
| `erlang-a-local-lambda-calling-itself-hangs` | erlang, rust |
| `rust-an-unused-over-s-function-with-a-guard-return-compiles` | rust |
| `rust-a-function-param-s-forward-from-an-if-or-a-guard-is-refused` | rust |
| `rust-a-launch-in-an-over-s-lambda-has-no-code` | rust |
| `rust-a-destructure-in-a-sort-s-or-a-reduce-s-function-is-refused` | rust |
