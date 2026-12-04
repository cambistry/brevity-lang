---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/463504f91723f8613a6ccf0c5f44f469b18a4224
---
# The bv board says when a fault happens

notes/board-faults-2026-12-02.md, (2). When an `ex` reaches the view, its message line names
the actor and the op, and points to `.scratch/faults.log`, rather than showing nothing or a
blank screen. Needs `opre-keeps-every-fault`.
