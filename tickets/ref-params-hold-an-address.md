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

## Decisions (2026-12-01, the user)

- **An own cell granted (`f(*n)`)** holds the cell's address, and its `$get`/`$set` are handled at
  once, in place, inside the owner's turn (rule 2 of `cells-as-actors-ordering-2026-11-11.md`). On
  erlang, never a send to itself.
- **A granted entry under T2:** accepted until T3 lands with Opre: a read waits on `$get` to
  `c:[k]`, and the owner handles other messages meanwhile, as for `c[k]` in place.
- **`x <- v` on a granted entry** waits for the `$set` ack, as `c[k] <- v` in place does. A
  fire-and-forget write (`(c[k] <- v)...`) is `design-a-fire-and-forget-write-to-an-entry`.
- **`sub x` on a ref param** stays refused (a function can't subscribe to its param): dropped
  from the Want.
