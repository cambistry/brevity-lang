---
created: 2026-12-22
---
# Fix: Plover's callback test on rust times out under the full run

Problem: `__tests__/plover/callback/callback.test.js`, "a function passed to another file actor, on
rust › is called back, from the body", exceeded jest's 5000 ms in `npm run test:plover` (the suite
took 322 s; other plover suites ran 190–370 s beside it). Run alone on the same tree it passes, its
first rust send taking 1102 ms and the next ones about 550 ms: the first send to a rust actor pays
its start, and under the full run's load that passes 5 s.

Seen on the combined tree of `a-bind-is-one-node-its-type-always-set` and
`codegen-decides-nothing-inventory-and-its-check` (generated code unchanged from `main`).

Expect: it passes in every run, the actor's start no part of the test's time.

## Work

- Find what the first rust send waits on (the binary's start, a build, the host's connection) and
  take it out of the test's time: started in `beforeAll`, or the host made ready before the first
  `send`. No longer timeout for the test.
- The same in the other plover suites that start a rust actor in their first `it`.

## Seen again (2026-12-22)

- On `main` (ae0039a88), `npm run test:plover` alone: `callback` (4) and `body` (1) on rust, the
  first `send` over 5000 ms; the suites took 365 s and 259 s.
- On a combined tree beside it: `callback`, `body` and `lambda_to_reading_param` on rust, in a
  plover-only run too; in the full run, 24 rust tests across four suites (`command` as well),
  most on the 300 000 ms `beforeAll` (the build). Each passes run alone (33 of 33).
- So it isn't the full run's load alone: plover's own suites, run side by side, start enough rust
  actors at once to push a first send past 5 s. Every plover suite with a rust actor is in scope.

## Folded in: `rust-opre-body-test-times-out-inside-the-suite` (2026-12-29)

`body` is one of the suites that ticket has in scope. Kept from it:

- `body.test.js` on rust, "is answered once the body has run" and "and so is one through the root",
  took 128 s and 241 s in two full runs (2026-12-18/19) against 18 s in a green one.
- Its three `n` messages reach `/model/m` while the body waits on `/model/p`'s `folder`. So check for
  a second cause than the actor's start: a race in rust's held messages (`bv_held`) that load
  exposes. Time the spawn and the first reply under load; a race is fixed in rust's wait.
