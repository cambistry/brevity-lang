---
created: 2026-12-01
---
# Workstations claim tickets and work the queue together

Today the queue workflow (`memory/workflow.md`, `memory/ticket_worktrees.md`) assumes one agent.
Several workstations working at once would take the same top Queued ticket, and each lands by
rebasing onto a `main` the others keep moving. One station already meets this: a landing
stopped twice on 2026-12-01 because ticket commits reached `main` between the rebase and the
squash, and each time the full suite had to run again.

Want: a true automatic multi-workstation workflow.

- **Claiming.** A station takes the top Queued ticket by claiming it where every station sees
  it at once (a claim on the `kanban` branch, such as the move to Active with the station's
  name). A claim that loses the push race is given up, and the station takes the next ticket.
  A claim whose station has gone quiet can be released.
- **Rebasing and landing nicely.** A station rebases often, lands only on a `main` it tested,
  and when `main` moves under it, retries without a full rerun when nothing it depends on
  changed (a ticket-only commit, say). Two stations never land over each other, and
  conflicts stop only the station that has them.
- **Shared state stays consistent:** one test process per machine, caches shared safely,
  board moves pushed and checked.

Related: `tickets-live-on-the-kanban-branch` (tickets off `main` would remove the ticket-only
commits that move it) and `agent-updates-tickets-through-the-board-s-opre-api` (claims through
the board's API).
