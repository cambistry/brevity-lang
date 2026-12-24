# Every call is a message to an address — 2026-12-24

Settles, for calls, rule 6 of `codegen-decides-nothing-2026-12-22.md` ("What a call is, by its
callee's or receiver's form"). Ticket `the-lowered-tree-names-each-call-s-kind`; its decisions
are the user's, 2026-12-24.

## Decision

1. **Every call is a message to an address:** `to`, an op, its args. No kinds sorted by the
   call's written form. An own function, an enclosing actor's, an instance, a dependency, the
   host, a function value and a `use` member (`use :get = svc`) are each a message to an address.
   Anything local is an address as well as anything remote (`function-value-arms-2026-12-23.md`
   decision 5: every function value is its rooted address).
2. **The address is static or a value.** A static one is written out whole in the front end, as
   `call.wire` (src/wire.js `lowerRemoteCalls`) is for a remote call: that lowering is carried to
   every call. A value's address is read at run time, from a binding whose `ty` the tree carries.
3. **A construction is an op, `$new`,** sent to a class in this program, a dependency's address,
   or a value typed `Actor`; not a kind.
4. **Inside or outside is the lowered tree's,** the same on every target: inside, under this
   actor, run in its turn; outside, a message whose reply is awaited. An enclosing actor's
   function (`outerFnCall`/`outerLevel`) is outside, at the enclosing actor's address. A value's
   address is settled at run time by the same rule.
5. **An inside call's reply is the same data as an outside one's:** the same tuple, the same
   `ty`. Calling or replying to the host is no different, from a data-flow view, from any other.
6. **A direct call to an inside address is the local-call optimization** (a later epic): it may
   change how a call is delivered, never its reply. Until then every target sends inside calls as
   messages too.

## Why

Each codegen sorted calls by its own name sets (`actorFnNames`, `dependencyNames`,
`lambdaVarNames`, `childActorVars`, `heldInstance`, …), and each sorted them differently: a
callee typed `Actor` was a `$new` on js and rust and not on erlang; a union receiver had no class
in any of them. Every own function's call is already a message to the actor itself on all three
(`self_send_re(<<"~two">>, …)`, `self_send_at(…, "~two", …)`, `#_selfRead(…, "~two", …)`): the
forms differ only in how their address is found.

## Open

- An own function's address: the actor's own, op its path (`~two`, as every target sends it), or
  the function's rooted address (`:~two`, a function value's), called.
- Whether `to` is `call.wire` carried to every call, one field, or a field beside it.
- A class's own function, called from its code: its address is the instance's, a run-time value
  the actor has as itself. Whether that is a third form, `self`, or a value read off a binding.
