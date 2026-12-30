---
created: 2026-12-29
children: each-target-decides-where-a-body-ends, rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies, fix-a-catch-s-body-has-less-code-than-a-body-on-every-target, erlang-a-silent-function-firing-itself-past-a-guard-hangs, rust-a-writer-lambda-ending-in-a-statement-if-is-refused
commit: https://github.com/cambistry/brevity-lang/commit/278a7effad13ea6341f862a45ed6462eb9cfdc79
---
# A body should end alike on every target

Today: an early return, a fall-through, a guard before a bind and a launch in a lambda each run differently per target, or have no code on one.

Expect: where a body ends, and which lines are statements, is decided once in the front end, and each target emits it.

## Order

Its 9 open bugs were merged into these 2 (2026-12-29): the front end and js first, then erlang and rust. Another 3 were found fixed on `main`.

| Ticket | Bugs merged | Where |
|---|---|---|
| `each-target-decides-where-a-body-ends` | 6 | front, js, erlang |
| `rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies` | 5 | rust |

`rust-a-writer-lambda-ending-in-a-statement-if-is-refused` was merged in too (2026-12-29), and `erlang-a-silent-function-firing-itself-past-a-guard-hangs` into `each-target-decides-where-a-body-ends`.

`fix-a-catch-s-body-has-less-code-than-a-body-on-every-target` (2026-12-29) blocks `each-target-decides-where-a-body-ends`'s send-back, and goes on this branch before its fixup.
