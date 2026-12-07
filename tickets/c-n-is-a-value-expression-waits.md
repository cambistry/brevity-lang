---
created: 2026-12-07
---
# (c <- n) is a value expression (waits)

## Blocked

Waits on question 1 of `writes-are-one-way-and-waits-to-waits` (how a waiting write gets its ack
on the wire): `(c <- n)` as a replying body's last line is the reply and waits, which needs that
ack. As written, this is that ticket's `(c <- n)` bullet (`(c <- n)` as a statement: an
unused-value error; as a replying body's last line: the reply, waiting). Asked whether it is
a split to work on its own or covered there. Nothing started.
