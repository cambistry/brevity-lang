---
created: 2026-12-28
---
# Fix: Rust refuses a launch in an `over`'s lambda

Found probing `a-body-s-trailing-statement-as-its-value-is-decided-once`; the same on `main`.

Problem:

```brevity
n *Integer = 0
g. = { n <- n + 1 }
@overLaunch! = {
  over([1, 2]) (a) -> { g... }
}
```

Rust refuses it at compile: `rust: a 'LaunchStatement' statement in a loop's body has no code`.
Erlang runs it, rightly (`n` is 2 after); JS runs the lambda and drops the launch, a bug of its own
(`js-a-lambda-s-launch-of-an-own-silent-function-never-runs`).

Expect: rust runs it as erlang does.

## Closed (2026-12-29)

Merged into `rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies`.
