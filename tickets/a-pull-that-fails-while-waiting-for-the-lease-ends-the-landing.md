---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/80ff5d2a7fee5a22fda6bd7fb5fa96195de60f87
---
# Fix: a pull that fails while waiting for the landing lease ends the landing

From `stations-land-one-at-a-time-under-a-landing-lease`. On 2026-12-01 a landing that waited for
another station's lease stopped with `land: kanban: pull failed; resolve in .kanban`; `.kanban`
was clean and the next pull succeeded, and the retried landing went through. The waiting loop
(`takeLease`, `kanban/claim.mjs`) pulls every `KANBAN_LEASE_POLL` seconds, so it meets the board
app's own fetch far more often than a one-off pull does (the "Cannot rebase onto multiple
branches" race in memory/workflow.md).

Want: a failed pull while waiting is tried again after the next poll, and only a pull that keeps
failing (a real conflict) ends the landing, saying so. Test (`npm run test:board`): a pull that
fails once while the lease is held elsewhere doesn't end the landing.
