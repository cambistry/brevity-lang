---
created: 2026-12-28
---
# Rust: a launch in an `over`'s lambda has no code

Found probing `a-body-s-trailing-statement-as-its-value-is-decided-once`; the same on `main`.

```brevity
n *Integer = 0
g. = { n <- n + 1 }
@overLaunch! = {
  over([1, 2]) (a) -> { g... }
}
```

Rust refuses it at compile: `rust: a 'LaunchStatement' statement in a loop's body has no code`.
Erlang runs it (`n` is 2 after); JS runs the lambda and drops the launch
(`js-a-lambda-s-launch-of-an-own-silent-function-never-runs`).
