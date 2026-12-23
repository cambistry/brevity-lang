---
created: 2026-12-22
---
# Releasing a claim leaves the ticket in WIP

`node kanban/claim.mjs release <slug>` (`release`, kanban/claim.mjs) removes the claim file and
nothing else: the ticket stays in WIP, unclaimed. work.md ("A claim released … puts the ticket
back in Queued, where it was, never left in WIP unclaimed") and claim.mjs's own header say it goes
back to Queued. 2026-12-22: `a-bind-is-one-node-its-type-always-set` released this way stayed in
WIP until the user moved it by hand (`.kanban` df1d78592).

## Want

- `release` sets the ticket aside as `block` and `depend` do (`setAside`): out of WIP, to the
  top of Queued, its claim removed, in one commit.
- A test beside the claim script's own: a released ticket is in Queued, at the top, unclaimed.
- The fix copied to `~/code/kulakanban` (memory/workflow.md, User).
