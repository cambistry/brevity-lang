---
created: 2026-12-28
---
# Fix: JS: a lambda's launch of an own silent function never runs

Found probing `a-body-s-trailing-statement-as-its-value-is-decided-once`; the same on `main`.

Problem: a local silent lambda whose body launches one of the actor's own silent functions runs on
Erlang and not on JS:

```brevity
n *Integer = 0
g. = { n <- n + 1 }
@b. = {
  q. = () -> { g... }
  q.()
}
@read = { n }
```

`b.` then `read`: Erlang replies `re: 1`, JS `re: 0`. The lambda itself runs: one whose body writes
the cell directly (`q. = () -> { n <- n + 10 }`) bumps it on both. So the launch inside the lambda
(`LaunchStatement` of `g.`) is what JS drops. Rust not probed.

Expect: the launch runs on JS as on Erlang, here and in an `over`'s lambda (below).

## Also in an `over`'s lambda (2026-12-28)

Found again probing `a-body-s-trailing-statement-as-its-value-is-decided-once`.

Problem:

```brevity
n *Integer = 0
g. = { n <- n + 1 }
@overLaunch! = {
  over([1, 2]) (a) -> { g... }
}
@count = { n }
```

`overLaunch!` then `count`: Erlang `re: 2`, JS `re: 0`. Rust refuses it at compile
(`rust-a-launch-in-an-over-s-lambda-has-no-code`).

## Folded in: `js-a-fire-inside-a-lambda-never-runs` (2026-12-29)

The same dropped call, given an arg. Kept from it, to be a test too:

```brevity
n *Integer = 0
note. = (k Integer) -> { n <- n + k }
@over! = {
  over([1, 2]) (k Integer) -> { note(k + 100)... }
  return 0
}
@read = { return n }   \ after `over!`: js 0, erlang 203; expect 203
```

The lambda's body parses as an `ImplicitReturn` of the call of `note.` (`elidedDot: true`), not a
launch, and src/codegen/javascript/classes.js writes a body with nothing in it. Once it runs,
`site/board/board.bv`'s readers may fire in an `over` again.

## Closed (2026-12-29)

Merged into `each-target-decides-where-a-body-ends`.
