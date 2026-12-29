---
created: 2026-12-19
---
# Fix: Rust: the opre body test times out inside the suite

Problem: `__tests__/opre/body/body.test.js`, "a message to an actor whose body waits, on rust": "is
answered once the body has run" (and once also "and so is one through the root") exceeds its 5000 ms
in `npm run test`'s opre run, on two branches readied 2026-12-18/19
(`a-function-passed-to-another-file-actor-is-refused-unhandled`, and
`a-rest-param-after-another-param-doesn-t-build-on-erlang`, which touches neither opre nor rust's
waits). The file took 128 s and 241 s in those runs against 18 s in a green one. It passes alone
(rust under 1 s) and in `npm run test:opre` by itself (199/199).

The three `n` messages reach `/model/m` while its body waits on `/model/p`'s `folder` (a `Command`
read). Unknown whether it's the rust process's start under load eating the 5 s (the build is in
`beforeAll`, 300 s, but the process spawn and `/model/p`'s may not be) or a race in rust's held
messages (`bv_held`) that load exposes.

Expect: it passes in every suite run.

Find which: time the spawn and the first reply under load; if it's start-up, the test's wait should
cover the actor coming into existence; if it's a race, fix it in rust's wait.

## Closed (2026-12-29)

A duplicate, folded into `plover-callback-on-rust-times-out-under-the-full-run`, its details with it.
