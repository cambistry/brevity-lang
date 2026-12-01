---
created: 2026-12-01
---
# Ref params hold an address: get and set are messages

Split from `an-actor-s-entry-as-an-address-value`. A `*T` or `&T` param shares a cell in
process: `f(*n)` passes the cell itself (`{ value: … }` in js, the equivalent in erlang and
rust), and a read or write of the param touches it directly. The model is otherwise:
`notes/cells-as-actors-ordering-2026-11-11.md` has a cell be an actor answering `get`, `set`,
`update` and `subscribe`, so get and set are message operations, even locally.

Want: a `*T` / `&T` param holds an address. A read sends `$get` to it, `x <- v` sends `$set`,
`sub x` sends `$sub`, on js, erlang and rust. `f(*n)` grants the cell's address.

Then granting an actor's entry comes for free: `f(*c[k])` and `f(&c[k])` pass `c:[k]`. Today
both are compile errors ("granting an entry to a ref param isn't supported"); this ticket
removes them and tests each grant on all three targets.

Before code: the note defers its ordering rule (T3) to Opre transactions. Read it through and
take any ordering question to the user first.
