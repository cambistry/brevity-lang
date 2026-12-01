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

## Blocked

Waits on the user: ordering questions, per "Before code". Read: `notes/cells-as-actors-ordering-2026-11-11.md`
(T3 deferred to Opre, turns are T2 today), `notes/actor-pointers-2026-11-27.md` (a call-site grant reaches
only a local function). Facts: `$set` at an entry is acknowledged (`re: ['#<:>']`,
`__tests__/operators/actor_entries.test.js`); `src/validate.js:63` refuses `sub` on any param of a
function; the grant errors are `src/parser.js:3017` and `:3091`.

1. **An own cell granted (`f(*n)`).** `f` is local, so it runs in the owner's turn: by rule 2 its
   `$get`/`$set` to `n`'s address are delivered at once, in place (on erlang, never a send to self,
   which would deadlock). Leaning: yes; the address is real, the dispatch is in place.
2. **A granted entry under T2.** Reading `x` granted from `c[k]` awaits `$get` on `c:[k]`; under T2 the
   owner admits outside traffic during that await, so `x <- x + 1` isn't atomic. Leaning: accept, as
   for `c[k]` used in place today, until T3 lands with Opre.
3. **`x <- v` on a granted entry.** Await the `$set` ack before going on, or send and go on, relying on
   per-sender order (rule 1)? Leaning: as `c[k] <- v` does in place today.
4. **`sub x` on a ref param.** The Want has it send `$sub`; today a function can't subscribe to its
   param (its subscription would outlive the call), and the parent ticket keeps `sub a[k]` refused.
   Leaning: keep the refusal, and drop `sub x` from the Want.

Done: nothing in code; worktree `.worktrees/ref-params-hold-an-address` on `t/ref-params-hold-an-address`, at `main`.
Next: record the answers as a decision, then make the ref param an address on js, erlang, rust, and
lift the two grant errors with a grant test per target.
