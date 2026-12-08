---
created: 2026-12-07
---
# Fix: the board's start test should not time out under load

`kanban/bv/__tests__/start.test.js`, "titles its tab with the checkout it is of", waits 25 s
(`until`) for the board's first paint, and each case builds the whole app first, in a fresh root
with no build cache. Alone a case takes about 7 s. Under load (a load average of 30 to 60, as
after a full suite on this machine) it sees nothing in 25 s and fails, and with it a landing's
`npm run test && npm run test:board`: it stopped `a-bind-of-a-value-nothing-types-is-a-compile-error`
once, and failed on `main` 4 runs of 4 at a load of 36 (2026-12-07).

Options: a wait sized for the build under load (the ceiling only costs time when it's slow); one
build shared by the file's cases (a build cache seeded once); or the cases run against one host.
