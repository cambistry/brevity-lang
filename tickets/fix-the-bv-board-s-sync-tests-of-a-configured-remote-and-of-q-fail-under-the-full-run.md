---
created: 2026-12-30
---
# Fix: the bv board's sync tests of a configured remote and of `q` fail under the full run

Met readying `a-dynamic-value-is-read-by-what-it-is` (its branch at 47bb69d1c; the change touches
no board code).

Problem: in `npm run test` (the board's run after the targets'), `kanban/bv/__tests__/sync.test.js`
failed two tests:

- "syncs with the remote and branch its .config.yml names, …" (line 303): `refs/remotes/hub/kanban`
  was `75569416…`, origin's `kanban` `987ecfaf…`. The test waits until origin's `kanban` moves, then
  reads the tracking ref, which a push may not yet have updated.
- "q waits for the last sync, and leaves only its failure on the screen" (line 331): the output ended
  `syncing order…    [K`, with no `sync: …` failure line.

Right after that run, the file alone passed 15 of 15, and `npm run test:board` passed 344 of 344.

Expect: both pass in every run. The first waits for the state it reads (the tracking ref equal to
origin's), and `q` gives the sync's failure line however slow the sync is.
