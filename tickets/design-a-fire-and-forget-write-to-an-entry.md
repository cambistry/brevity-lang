---
created: 2026-12-01
---
# Design: a fire-and-forget write to an entry

From `ref-params-hold-an-address` (the user, 2026-12-01). `x <- v` on a granted entry, like
`c[k] <- v` in place, waits for the `$set` ack. A trailing ellipsis would send without waiting,
as a call's does: `(c[k] <- v)...`.

Decide: the spelling (`(c[k] <- v)...`, or another), whether it applies to every `<-` that sends
(a cell of another actor, an entry, a granted ref), and what a refused write does when nothing
waits for it.
