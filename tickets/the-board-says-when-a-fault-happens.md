---
created: 2026-12-02
---
# The bv board says when a fault happens

notes/board-faults-2026-12-02.md, (2). When an `ex` reaches the view, its message line names
the actor and the op, and points to `.scratch/faults.log`, rather than showing nothing or a
blank screen. Needs `opre-keeps-every-fault`.

## Blocked

Waits on `opre-keeps-every-fault` (claimed by another station): the fault log this reads. Nothing built.
