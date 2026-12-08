---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/be-able-to-retitle-a-ticket-file
---
# Be able to retitle a ticket file

Might need a forwarding mechanism.

## Decision

(the user, 2026-12-07) A meaningful title matters, and drift sometimes needs fixing. This ticket
is a quick manual retitle; an automatic process may come later.

Defaults taken:
- `node kanban/claim.mjs retitle <slug> "<New title>"`: rewrites the `# Title`, renames
  `tickets/<slug>.md` to the new title's slug (the board's `slugify`), and rewrites the slug in its
  list line, `blocked`, `claims/` and other tickets' text. One `kanban` commit
  (`retitle: <old> -> <new>`), pulled first and pushed.
- Refused, saying the slug stays, when the ticket has a `t/<slug>` branch (here or on origin) or a
  `kanban/landed` line: its slug has left `kanban`. Changing only the heading (`e` on the board)
  is still open to it. No forwarding stubs.
- Refused when the new slug is already a ticket.
