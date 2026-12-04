---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/3d0501244e2e6437fc964ff83fda348cbc0146c6
---
# Fix: the board's reload wait times out under load

`kanban/__tests__/drop.test.js` waits for the board to reload after a change on disk with
`reloadedWhen`: 100 polls of 10 ms, 1 s in all. Under `kanban/land.mjs` (the board suite run in a
worktree while jest runs its other files in parallel) the file watch can take longer, and
`a carried card stays where it is carried › when the lists change on disk` fails with "the board
did not reload". It failed two landings in a row on 2026-12-01
(`a-claimed-card-always-shows-its-claimant`), and passed alone and on the third try.

Want: the wait doesn't fail a landing for a slow watch: a longer bound, or a wait on the watch
event itself rather than on time. Check the other board tests that poll for a reload
(`watch.test.js`, `missing.test.js`) for the same bound.
