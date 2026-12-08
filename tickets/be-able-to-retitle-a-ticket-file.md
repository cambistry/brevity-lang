---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/be-able-to-retitle-a-ticket-file
---
# Be able to retitle a ticket file

Might need a forwarding mechanism.

## Decision

(the user, 2026-12-07) A rename of the ticket's file, its slug, not its title: a quick manual
mechanism inside the board. An automatic process may come later.

Defaults taken:
- `s` on the board offers the slug the ticket's title gives, edited on the status line; enter
  renames the file and writes the new slug for the old in its lists (as moves, so a sync that
  rebases makes them again), its claim, its blocked flag and every ticket naming it as a word of
  its own.
- Refused, the slug kept, once it has gone beyond `kanban`: a `t/<slug>` branch here or on
  origin, or a line of `main`'s `kanban/landed`. No forwarding. A slug another ticket has is
  refused too.
