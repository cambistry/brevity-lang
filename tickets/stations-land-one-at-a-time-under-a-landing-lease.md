---
created: 2026-12-01
---
# Stations should land one at a time, under a landing lease

Follow-up to `workstations-claim-tickets-and-work-the-queue-together`.

Today: `kanban/land.mjs` races. A station tests, then pushes `main`; when another station landed
meanwhile, the push is refused and it reruns the suite on the new `main` (when what `main`
gained touches code or tests). The race window is a whole suite run, so a station can lose
round after round: on 2026-12-01 `keyword-run-fixtures-are-built-from-the-keyword-list` lost
three times to the Mac mini's code landings and ran the full suite three times before it
landed. After five tries `land.mjs` gives up.

Want: a landing lease on the `kanban` branch (a `landing` file: the station, when it took it,
and a time it lapses). A station takes it before rebasing and testing, holds it through the
push, and releases it after; the push of the lease decides who holds it, as for claims. Others
wait their turn rather than race, so no station tests twice for a landing. A lease past its time
(a station gone quiet or crashed) lapses and can be taken. The board could show who's landing.

Decide: what a waiting station does meanwhile (wait, or work on and come back), and the lease's
time (longer than a full suite run).

## Decisions (2026-12-01)

- **A waiting station waits** for the lease, then lands. Parking the landing to work on something
  else meanwhile is `a-station-waiting-to-land-parks-its-work-and-takes-another`.
- **The lease's time** is how long a whole suite takes to run cold, plus a couple of minutes:
  measure a cold `npm run test` when building this, set the default from it, and let an
  environment variable change it.

## Blocked

Waits on `a-board-reload-wait-times-out-under-load`: its flaky reload wait failed the landing's
`npm run test:board` (alone it passes about half the time).

Done (WIP on `t/stations-land-one-at-a-time-under-a-landing-lease`, board tests green apart from
that flake): `takeLease` / `releaseLease` / `leaseOf` in `kanban/claim.mjs` (git helpers per board
worktree, `on(wt)`); `land.mjs` takes the lease on `<repo>/.kanban` before the loop and releases it
in a `finally`; three tests in `kanban/__tests__/land.test.js`; `kanban/README.md`. The default,
7 minutes: a cold full suite took 4m23s (empty rust cache).

Next: when the blocker lands, `git rebase main` and land with `--test "npm run test:board"`.
