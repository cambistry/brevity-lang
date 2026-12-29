---
created: 2026-12-01
---
# Design: a fire-and-forget write to an entry

From `ref-params-hold-an-address` (the user, 2026-12-01).

Today (2026-12-01): `x <- v` on a granted entry, like `c[k] <- v` in place, waits for the `$set`
ack.

Expect: as the decision below settles it. First proposed: a trailing ellipsis would send without
waiting, as a call's does: `(c[k] <- v)...`.

Decide: the spelling (`(c[k] <- v)...`, or another), whether it applies to every `<-` that sends
(a cell of another actor, an entry, a granted ref), and what a refused write does when nothing
waits for it.

## Decision (the user, 2026-12-07)

Settled by `questioning-c-n`: every `<-` that sends (another actor's cell, an entry, a granted ref)
is one-way, and `<--` (`<||` for an update) writes and waits. No ellipsis on a write. Design in
`notes/writes-are-one-way-2026-12-07.md`. What a refused one-way write does is
`decide-what-a-refused-one-way-write-does`.
