---
created: 2026-12-01
---
# One test process per machine, enforced by a lock

Split from `workstations-claim-tickets-and-work-the-queue-together`.

Today: "one test process at a time" is a rule in memory (`memory/testing.md`), followed by the
agent, not enforced. Two runs at once hang, and two rust runs share `rust/w{N}` workspaces and
poison the cache. With several stations, or several sessions on one machine, nothing stops it.

Want: a test run takes a machine-wide lock (e.g. a lock file in `~/.cache/brevity/`) before it
starts, and waits for it, or refuses with who holds it. The rust cache, keyed by content, and
worktrees that clone their cargo workspaces already look safe to share; check that holds.
