---
created: 2026-12-29
children: each-target-decides-where-a-body-ends, rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies, erlang-a-silent-function-firing-itself-past-a-guard-hangs, rust-a-writer-lambda-ending-in-a-statement-if-is-refused
assigned: Chriss-Mac-mini
---
# A body should end alike on every target

Today: an early return, a fall-through, a guard before a bind and a launch in a lambda each run differently per target, or have no code on one.

Expect: where a body ends, and which lines are statements, is decided once in the front end, and each target emits it.

## Order

Its 9 open bugs were merged into these 2 (2026-12-29): the front end and js first, then erlang and rust. Another 3 were found fixed on `main`.

| Ticket | Bugs merged | Where |
|---|---|---|
| `each-target-decides-where-a-body-ends` | 5 | front, js |
| `rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies` | 4 | rust |
| `erlang-a-silent-function-firing-itself-past-a-guard-hangs` | added 2026-12-29 | erlang |
| `rust-a-writer-lambda-ending-in-a-statement-if-is-refused` | added 2026-12-29 | rust |
