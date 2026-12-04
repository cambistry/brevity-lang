---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/ff2723899228f0cfa2ea13fea2bdfa7c6f97286d
---
# The bv board's Tickets should read each ticket once at launch, and only a changed one after

From `profile-the-bv-board`: launch reads each of 658 tickets twice (1380 file reads; 659 reads through Tickets' Dir), and `reload!` reads every ticket again when any one changes (`sub tickets` in `kanban/bv/model/tickets.bv`). Read each once, and on a change only that one. Measure with `node kanban/profile-bv.mjs`.
