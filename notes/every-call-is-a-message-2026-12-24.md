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

7. **An own function's call is to self,** its op the function's path (`~two`): in a file, a
   singleton, a class or an instance alike (`bare-is-outside-self-2026-12-24.md`). A function
   value `#<:two>` called is that message.
8. **A class's own function, called in its code, is to self** too: self is the actor whose code
   it is, an instance included. No binding of itself.
9. **One field, `to`, on every call** (the user, 2026-12-26): `{ kind: 'static' | 'value' |
   'self', … }`. `call.wire` (src/wire.js `wireCall`'s address) is folded into it, not kept
   beside it. How self is spelled on the wire (`to: ":"` or none) is
   `bare-is-outside-self-2026-12-24.md`'s open item; each runtime sends a self call as it does
   until that is settled.

10. **An actor of this program is a `static` address, naming its declaration** (the user,
    2026-12-26). `Box(1)` is `$new` to the class `Box`, a declared actor that exists before any
    instance (`an-actor-is-an-addressed-tuple-2026-12-21.md`); the instance's address is the reply.
    Within a file the name resolves lexically (`bare-is-outside-self-2026-12-24.md`), so the
    compiler knows which actor it names. The op stays `$new` for now: 12-21's empty op `$` isn't
    taken up.
11. **No addressing by levels: what is outside self has a name** (the user, 2026-12-26). An
    enclosing actor's function or cell (`helper(n)`, `k`, written in a class declared in `W`'s
    instance body) is `static`, addressed by its bare name: `{ kind: 'static', name, owner }`, the
    owner its declaration. Which instance answers is settled at run time by resolving outward, as
    for any bare name. A runtime's walk up the creation chain is delivery, worked out from `owner`,
    not part of the address.
12. **`class(args)` is `$new` to `{ kind: 'self', name: 'class' }`** (the user, 2026-12-26): the
    source's own name for self's class, whatever class self is at run time (a `Lap` instance
    running `Counter`'s code builds a `Lap`). It isn't resolved lexically to a declaration, as
    decision 11's names are.

## Why

Each codegen sorted calls by its own name sets (`actorFnNames`, `dependencyNames`,
`lambdaVarNames`, `childActorVars`, `heldInstance`, …), and each sorted them differently: a
callee typed `Actor` was a `$new` on js and rust and not on erlang; a union receiver had no class
in any of them. Every own function's call is already a message to the actor itself on all three
(`self_send_re(<<"~two">>, …)`, `self_send_at(…, "~two", …)`, `#_selfRead(…, "~two", …)`): the
forms differ only in how their address is found.

## Open

- How a `static` address of this program, and `class`, are spelled on the wire (`:*` in
  `class-of-and-self-return-2026-11-23.md`, or the name as written): with
  `bare-is-outside-self-2026-12-24.md`'s open items. Decision 11 leans its item 1 to "the name as
  written, resolved outward at each self".
