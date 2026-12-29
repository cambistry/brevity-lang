---
created: 2026-12-01
---
# Enforce that `main` is landed only through `kanban/land.mjs`

Follow-up to `workstations-claim-tickets-and-work-the-queue-together`, after trying that flow
as built.

Today: `kanban/land.mjs` runs the suite before its first try, reruns it after losing a push race
only when `main` gained more than `kanban/landed`, `notes/`, `memory/` and top-level `*.md`, and
stops on a rebase conflict (the next run tests from scratch). Nothing makes a station use it: a
hand-made merge and push of `main` skips all of it. A rerun uses the test command the ticket
landed with, so a board ticket (`npm run test:board`) doesn't run the full suite when compiler
code lands on `main` meanwhile.

Expect: one or more of these, to weigh after use:

- **A pre-push hook** that `land.mjs` installs: a push of `main` is refused unless that commit
  was tested and squashed by `land.mjs`, with an escape hatch for the user's deliberate pushes.
  It can be bypassed (`--no-verify`, a machine without it); it catches mistakes.
- **A server-side check:** a GitHub branch rule requiring a CI status. Needs CI first.
- **The rerun's command:** whether code landing on `main` during a race always forces
  `npm run test`, whatever the ticket's own command.
