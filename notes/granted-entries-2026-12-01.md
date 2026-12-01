# Granting an actor's entry to a ref param (2026-12-01)

Follows `bracket-access-2026-11-30.md` (an entry is an address) and
`cells-as-actors-ordering-2026-11-11.md` (a cell is an actor; rule 2, the owner's own traffic is
handled at once; T3 deferred to Opre).

## Decision

- **`f(*c[k])` grants the entry for writes, `f(&c[k])` for reads,** to a local function's `*` or
  `&` param, as `f(*n)` grants a cell. The grant goes to a `*` param for writes and an `&` param for
  reads; anything else is a compile error.
- **Each read of the param sends `$get` to `c:[k]`; `x <- v` sends `$set` and waits for its ack,**
  as `c[k] <- v` in place does. A fire-and-forget write is
  `design-a-fire-and-forget-write-to-an-entry` (`(c[k] <- v)...`).
- **Turns stay T2 until T3:** while a read waits, the owner handles other messages, so
  `x <- x + 1` on a granted entry isn't atomic, as for `c[k]` in place.
- **A cell of the actor's own, granted (`f(*n)`),** holds the cell's address, handled at once in
  the owner's turn (rule 2): a shared cell in place is a correct implementation of that.
- **`sub x` on a ref param** stays refused, as subscribing to any param is: the subscription
  would outlive the call.

## How it's built

The function is called as a copy whose param is the entry's key: a read of it is `c[key]` and a
write `c[key] <- v`, the reads and writes `c[k]` already has on every target
(`src/entry_grants.js`).
