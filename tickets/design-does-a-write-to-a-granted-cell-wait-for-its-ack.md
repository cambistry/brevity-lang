---
created: 2026-12-04
---
# Design: does a write to a granted cell wait for its ack?

From review of `a-ref-param-holds-a-granted-address-across-functions` (`5679b469`).

Today: its decision says an actor cell granted goes as its address "by the same path as an entry", and
`src/entry_grants.js`'s header says `x <- v` sends `$set` and waits for its ack. What landed
differs: a write to a cell's address is posted, because a cell's `$set` has no reply; a write to
an entry's address waits.

So today a function in another file that writes a granted cell and reads it back relies on per-pair
message order, where at an entry it has the ack. Under T2
(`notes/cells-as-actors-ordering-2026-11-11.md`) that may be enough; it is a different guarantee
from an entry's, and no note states it.

Expect: not decided.

## To settle

- A cell's `$set` should reply, as an entry's does, and a granted write wait; or
- the posted write should stand, and `notes/granted-entries-2026-12-01.md` say so, with the ordering
  it relies on.

## Also: the test's ack

Today: in "an actor's entry granted from another file" the test plays the entry and acks `$set` with
`re: []`; a Brevity entry, in the next describe, replies `re: ['#<:~C:1>'], ty: [':~C']`.

Expect: the played ack is the real one, whichever way this settles.
