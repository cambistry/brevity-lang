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

## Blocked

Waits on `a-closure-captures-only-names-in-expressions-it-knows` (Queued): the granted copy of a
local function is an addressed closure arm, and a name it reads in interpolation (`"#{x}+#{v}"`,
`v` the handler's param) isn't captured on js.

Done (WIP on `t/ref-params-hold-an-address`): `src/entry_grants.js` lowers `put!(*c[k])` and
`get(&c[k])` first in `runExtractPasses`: a copy of the local function whose param is the key, a
read of it `c[key]` and `x <- v` `c[key] <- v`; the param kinds are checked (`*` for writes, `&`
for reads). The parser makes `EntryGrant` nodes (`*name[…]`, `&name[…]`), `checkRefArgs` lets
them through, `EntryGrant` is a node kind (`src/parser_types.js`). Tests in
`__tests__/operators/actor_entries.test.js`: two runtime cases (the read passes on js, the write
waits on the blocker) and two compile errors in place of the "isn't supported" ones.

Next: rebase after the blocker lands; run actor_entries on js, erlang, rust; full suite; a note on
granted entries (`notes/`).
