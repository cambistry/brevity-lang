---
created: 2026-12-22
---
# Plover's callback test on rust times out under the full run

`__tests__/plover/callback/callback.test.js`, "a function passed to another file actor, on rust ›
is called back, from the body", exceeded jest's 5000 ms in `npm run test:plover` (the suite took
322 s; other plover suites ran 190–370 s beside it). Run alone on the same tree it passes, its
first rust send taking 1102 ms and the next ones about 550 ms: the first send to a rust actor
pays its start, and under the full run's load that passes 5 s.

Seen on the combined tree of `a-bind-is-one-node-its-type-always-set` and
`codegen-decides-nothing-inventory-and-its-check` (generated code unchanged from `main`).

## Work

- Find what the first rust send waits on (the binary's start, a build, the host's connection) and
  take it out of the test's time: started in `beforeAll`, or the host made ready before the first
  `send`. No longer timeout for the test.
- The same in the other plover suites that start a rust actor in their first `it`.
