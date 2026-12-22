# Granting an actor's entry to a ref param (2026-12-01)

Follows `bracket-access-2026-11-30.md` (an entry is an address) and
`cells-as-actors-ordering-2026-11-11.md` (a cell is an actor; rule 2, the owner's own traffic is
handled at once; T3 deferred to Plover).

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

## A ref param holds the address

- **Any function takes a grant:** a local one, the actor's own, a file-level one, or one in
  another file. A `*T` / `&T` param holds the granted address (`c:[k]`); `g(*x)` passes it on,
  `g(&x)` too from a `*` param, and it survives recursion.
- **On the wire,** the address is tagged with the param's ref type, `*Text` / `&Text`, and a
  service document's signature says `(*Text)` or `x: *Text`. The receiver matches the tag as for
  any typed arg, so a `*Text` doesn't reach a `&Text` param. How a document states ref params more
  broadly is `design-ref-params-in-service-documents`.
- **What the caller grants of its own:** an actor cell goes as its address (`#<:~count>`), as an
  entry does; a cell passed bare to a `&` param is granted too, read live. A local ref
  (`n *Integer = 0`) has no address: granted to a local function it is shared in place; to any
  other function it is an error (`a-local-ref-granted-beyond-its-body-gets-an-address`).
- **A write waits for its ack at an entry,** whose `set […]` replies, and is posted at a cell,
  whose `$set` has none. Which one the address names is read off its last token (`[k]`).
- **An address under the actor** (`#<:~C:1:[k]>`, `#<:~count>`) is delivered there, as its own
  traffic; any other is sent.

## How it's built

`src/entry_grants.js`: a function with a ref param of a value type takes addresses (every actor-
level one, and a local one granted an entry). In it, a read of the param is a `$get` to the
address it holds and `x <- v` a `$set` (`heldAt`, addressed by `src/plover.js` at the value as it
is); at its calls, a grant is the address it grants (`EntryAddress`, `CellAddress`).
