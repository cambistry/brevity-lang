---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/46846574f5a1cebfe3cce233872294f3ba01399d
---
# Fix: the bv board's lists model keeps an older list when two changes to it overlap

`keep!` (kanban/bv/model/lists.bv) takes each change to a list as it comes (`sub lists`): it
waits on `Lines.slugs(l)` first, then reads `kept` and writes it, with nothing to wait on
between. That keeps two changes to different lists from losing each other. Two changes to the
same list can still finish in the other order: the one that came first, finishing last, writes
its older cards over the newer.

Seen under load (a CPU hog per core) in kanban/bv/__tests__/sync.test.js, "a first push makes
origin's branch": after the last test's sync made its move again (`git checkout -- lists`, which
writes inbox `beta`, then the move's replay, which writes inbox `alpha\nbeta` through the host
and is pushed at once), the board's model held `inbox:beta todo:gamma (unfiled):alpha` for the
test's whole 15 s wait, while the disk held `alpha\nbeta`. No later change corrected it.

Want: the last change to arrive for a list is the one kept, however their waits finish. Ways: keep
the raw `Lines` in `keep!` with nothing waited on before `kept` is written, and take the slugs
where it's read (`held!`); or number the changes per list and drop one older than what's kept.

Blocks `the-bv-board-s-cursor-leaves-its-ticket-when-a-change-lands-under-load`: its fix is to be
landed, and the board suite under load fails on this before it can be checked.

## Found (2026-12-05)

Not the keeps' order: the change never reached the model. Taking the changes one at a time in
`keep!` still failed under load, with the model at `inbox:beta` and the index at
`alpha\nbeta`. The host (opre/file.mjs) tells a Dir of a write through it only when the file's
content differs from what that File last saw (`rep.last`). A change made outside (`git
checkout`) reaches the Dir by the Dir's own watch, and leaves the File's `rep.last` as it was,
so writing that text back through the host (the move's replay) told the Dir nothing. The Dir is
now told each time; it keeps versions of its own. 40 runs of the board suite under load passed,
the view's cursor test with them.
