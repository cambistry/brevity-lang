---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/a17ffc727069b7cdabe887f38eb19843722ffda8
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

## Decisions (2026-12-01)

- **A claim** is a file on `kanban`, `claims/<slug>`, holding the station's full name, the
  claim time and the time of its last activity, committed with the move to Active. The push
  race decides: a station that finds another's claim after pulling gives up and takes the next
  Queued ticket.
- **A station's name:** `git config kanban.station`, else `BREVITY_STATION`, else the hostname
  without its domain. An agent session's claim is marked as one.
- **Its handle on the board** is automatic: the hostname shortened (domain, a possessive owner
  word and "MacBook" dropped, lower-cased, up to 4 letters, else initials), then only as long as
  needed to tell apart the stations with claims on the board, as git shortens hashes. An agent
  session's handle has `·a`. Each station's colour comes from its full name.
- **On the board:** a claimed card has a bar in its station's colour and the handle after its
  title; this station's claims stand out; a claim quiet past the stale threshold dims and shows
  its age. The split pane and full view say who claimed it and when; `--print` adds the handle.
  Claims stay off column headers, and nothing regroups a column.
- **Stale claims:** activity (a commit or push for the ticket) refreshes a claim. Past the
  threshold it shows as stale; only the user releases one.
- **Landing** is a script: rebase, test, squash onto the merge base, append to `kanban/landed`,
  fast-forward and push `main`, then release the claim and move the ticket to Review. When the
  push is refused, it fetches and retries; it reruns the suite only when the commits `main`
  gained touch more than `kanban/landed`, `notes/`, `memory/` and top-level `*.md`. Landing
  pushes `main` (standing authorization, part of this flow).
- **Not here:** one test process per machine (`one-test-process-per-machine-enforced-by-a-lock`).
