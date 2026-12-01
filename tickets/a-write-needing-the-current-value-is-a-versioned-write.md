---
created: 2026-11-27
---
# A write that needs the current value should be a versioned read, compute, write

Design: `notes/file-views-and-codecs-2026-11-27.md`, "Writes check a version", and
`notes/type-views-get-and-put-2026-11-28.md`. Depends on
`element-writes-derive-from-a-view-s-get-and-put`.

Today: a cell write stores the value it's given.

Want: every write that needs the current value compiles to: read `(value, version)`, compute,
write on condition that the version hasn't moved. These are a view write
(`md.body <- t`) and an automatic `!` call (`md.body!(t)`, `i.bump!`). A write that replaces the whole value is one unconditional write.
A local cell has a trivial version, so behaviour is unchanged today; this is the seam a File
plugs into.

Decision (2026-11-28): no retries. The read and the write are separate messages and nothing is
locked between them, so another writer can land in between: one outside Brevity (an editor,
`git`), another program on the path, or this program's own actors and handlers. On a
conflict the write fails with `conflict` as a propagated exception,
like any failed write, and the cell keeps its value.

Every target.

**Won't Do (2026-11-28):** merged into `file-of-c-binds-a-typed-address`. A local cell can't
conflict, so nothing here is observable before a File exists.
