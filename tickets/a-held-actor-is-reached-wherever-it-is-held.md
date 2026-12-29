---
created: 2026-12-29
children: a-set-on-a-held-actor-or-an-outer-cell-is-lost, a-held-actor-isn-t-asked-for-the-type-wanted, erlang-a-call-on-or-in-an-instance-fails-in-three-places, rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails, an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly
---
# A held actor should be reached wherever it is held

Today: a set, a call or an `as` on an actor held by a file, a class, a union, an `Anything` or a reply isn't sent to it, or never comes back.

Expect: which actor a set, a call or an `as` goes to is decided once, in the front end, and every target reaches it.

## Order

Its 12 open bugs were merged into these 5 (2026-12-29): the front end and js first, then erlang and rust.

| Ticket | Bugs merged | Where |
|---|---|---|
| `a-set-on-a-held-actor-or-an-outer-cell-is-lost` | 3 | front, js, erlang, rust |
| `a-held-actor-isn-t-asked-for-the-type-wanted` | 3 | front, js, erlang, rust |
| `erlang-a-call-on-or-in-an-instance-fails-in-three-places` | 3 | erlang |
| `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails` | 2 | rust |
| `an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly` | kept as it is | js, rust |
