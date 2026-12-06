---
created: 2026-11-30
commit: https://github.com/cambistry/brevity-lang/commit/568026f447863113b6ea68a09181b2e84bddaa78
---
# An easy way to see the link between commits and review tickets?

A ticket in Review has no link: `kanban/review.mjs` pushes its work to `t/<slug>` but writes
nothing in the ticket, and only `kanban/land.mjs` writes `commit:` (the landing commit). So the
bv board's `g` does nothing on a ticket in Review.

## Decision (the user, 2026-12-06)

- Moved to Review, a ticket's `commit:` is its pushed branch on github.com
  (`…/tree/t/<slug>`), and `g` opens that.
- Landed (the squash onto `main`), `commit:` becomes the landing commit's link, as today.
