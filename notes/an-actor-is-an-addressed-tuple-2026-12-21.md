# An actor is an addressed tuple; inheritance is overload order — 2026-12-21

With the user, 2026-12-21 (a design conversation). The direction and the forms are the user's;
"Follows" is worked through and stands unless the user says otherwise. Not implemented.

Bears on, and supersedes where it says so:
- `caret-composition-2026-11-19.md`: a definition as a merged stack of layers. `^` stands as
  sugar (below); the meaning is the unflattened tuple.
- `super-2026-11-19.md`: "for now the base stays merged into the subclass actor", and `super(…)`
  in a constructor. A constructor continues with `yield`; `super` is for functions only.
- `bvx-conclusions.md`, Part 5: `yield` as a superclass handing down to the child. `yield` goes
  the other way: from the head down the chain.
- `actors-not-classes-2026-11-18.md`: "`k(args)` is `$new` to the actor `k` holds". It is the
  empty op (below).
- `overloads-are-tuples-2026-12-15.md`, Open: "What an actor's positional clauses answer". They
  answer the empty op.
- `a-constructor-is-a-function-returning-an-actor-2026-12-19.md`: `new = (p) -> *{ … }` and
  `(p) -> *{ … } ^ { … }` as the class's spellings. The constructor is the class actor's
  positional clauses.

## Decision (the user)

- **An actor is a tuple with an address.** Its named slots are its ops; its positionals are the
  overload it answers when called with no op.

  ```brevity
  (
    (a) -> { … }        \ the empty op
    (b) -> { … }        \ the next clause of it
    go: () -> { … }     \ a named op
  )
  ```

- **An actor is a function: one that takes a message as its argument.** A function is an actor
  that takes no routing address (no op).
- **The empty op is a real op,** and a call directly on an actor sends it. A constructor is the
  class actor's positional clauses, written as bare clauses in its body:

  ```brevity
  C = actor {
    @class_method = { … }
    (n Integer) -> *{ … }     \ C(5)
  }
  ```

- **A class is a tuple whose positionals include its parent, resolved from the head.** No merge
  is needed: nested, it is an overload of functions and of actors, which are functions too.

  ```brevity
  C = *{
    @class_method = { … }
    (args1) -> *{ @a = { … } }
  }
  D = C ^ *{
    @class_method = { super }
    (args2) -> *{ @a = { … } }
  }
  E = D ^ (args3) -> *{ yield }
  ```

  is

  ```brevity
  (
    (args3) -> *{ yield }
    (
      (args2) -> *{ @a = { … } }
      (
        (args1) -> *{ @a = { … } }
        class_method: { … }
      )
      class_method: { super }
    )
  )
  ```

- **Dispatch goes down the list, own clauses and inherited alike, until one matches.** A layer
  may overload its constructor; its later clauses are tried before its parent's, as any
  overload's are.
- **A call that falls through is still of the class addressed.** `E(x)` answered by a clause of
  `C` makes an `E`: a subclass may exist only to add a param profile, and a call it doesn't fit
  goes on to its parent's.
- **The empty op is `$`, and public.** On the wire, `op: { $: x }` (`"$"` with no args), as
  `plover-op-call-object-2026-12-15.md` has every op; `$new` goes. A tier on it would mean nothing
  for a class's constructor: open to whom? Construction only by subclasses is an abstract class,
  a different concern.
- **`yield` continues a function chain:** overload guards, delegation, and constructors (an
  actor's `$` clauses). It tries the next clause, local or inherited, and so on down the list
  until one matches.
- **`super` continues an actor chain:** in a public or protected function it jumps to the next
  actor's definition of that function, past the current function's own later clauses (as
  `super-2026-11-19.md` has it: "the parent's definition, not the next clause").
- **`yield` in a constructor replies the base instance's address.** From that line the base's
  public and protected names are in scope locally, mid-construction; read before it, one is an
  error.
- **Every path or none** (`super-2026-11-19.md`, carried to `yield`): a constructor yields
  exactly once on every path, or on none, and never in a loop. A base on only some paths buys
  nothing, since the subclass could use it only where it surely exists. None builds no base,
  legal only where the subclass defines the parent's whole public interface. A fall-through to a
  parent's clause is another path, not a partial base.

## Follows

- **The dispatch rule.** A named op is answered by the tuple's own slot of that name; failing
  that, each positional is tried in order with the whole message. The empty op tries the
  positionals in order. A function answers only the empty op: sent a named op it is `unhandled`,
  and the next positional is tried.
- **`yield` is the overload's continuation that keeps its result:** the clauses after the
  current one, with the args given (bare `yield`, the args as received). `return unhandled`
  declines to the same place.
- **A parent class is in the tuple by address.** Class blocks inherit by delegation
  (`super-2026-11-19.md`, "In a class block"; `plover-extend-and-as-2026-11-20.md`: the parent's
  block is one actor): a class-level cell written through `D` is `C`'s, and `self` stays the
  instance. Only instance layers are built per instance, by `yield`.
- **Several parents** stand as `plover-extend-and-as-2026-11-20.md` has them (`super[A]`, the later
  parent winning, a diamond of class blocks fine, of instance layers an error for now). `C = A ^ B`
  is the tuple `(B, A)`: "later wins" in `^` is "head first" in the tuple.
- **`^` is sugar:** `D = C ^ *{ … }` is `D`'s tuple with `C` among its positionals, after `D`'s own.
- **A self-send means `self`, the whole tuple,** so from any layer it reaches the head's
  overrides (late binding, as `super-2026-11-19.md` has it). Only `yield` and `super` start
  partway down. How it is delivered: "`self` is bound by delegation", below.
- **Flattening is an optimization.** Where shapes are known the compiler may flatten the chain
  into one tuple (the head's named slot kept, positionals in order); the meaning is the nested
  tuple.
- **The keys are wire labels:** a public name bare, a protected one `~`-prefixed
  (`at-sigil-internal-and-quoted-names-2026-11-12.md`). On the wire a named op is
  `op: { go: x }`.
- **A cell is a named slot,** typed `*T`, and only a tuple with an address holds one
  (`tuple-is-a-form-2026-12-07.md`: a tuple by value never does).
- **A class's instance type is the union of its clauses' replies** (overloads-are-tuples,
  "Entries"): `k E` promises what every clause's actor answers. A method only the head's
  `*{ … }` defines is absent on an instance a fall-through built.
- **A singleton called** (`S()`) is an actor with no positional clause: `unhandled`, and a
  compile error where `S` is bound statically (12-19's refusal, from the general rule).
- **An actor body's named slot has a receiver:** the actor. The 12-19 rule (a named field written
  in place and received by nothing is an error) doesn't touch it.

## Worked through (the user, 2026-12-22)

```brevity
C = *{
  @class_method = { 1 }
  (a:) -> *{ @a = { a }; @cm = { class.class_method } }
}
D = C ^ *{
  @class_method = { super + 1 }
  (a:) -> *{ yield; @a = { super } }
}
E = D ^ (a:) -> *{ yield }
```

The class tuples, and the instance `E(a: 1)` builds:

```brevity
C: ( (a:) -> *{ … }, class_method: { 1 } )
D: ( ( (a:) -> *{ yield; … }, class_method: { super + 1 } ), C )
E: ( (a:) -> *{ yield }, D )

e = (
  ( a: { super } )                               \ D's layer
  ( a: { a }, cm: { class.class_method } )       \ C's layer
)
```

- **Nothing is flattened; continuation propagates outward through the nesting.** A tuple knows
  only its own entries. When D's clause yields and its group has no later clause, the group is
  exhausted and its container tries its own next entry, `C`. The effect is the flattened order,
  but no actor ever holds the flattened list, and it must not need to: a parent class or
  instance may live in another process, so every step is a message between neighbours, as
  `plover-extend-and-as-2026-11-20.md` has it ("nobody talks past their direct parent").
- **In a constructor, `yield` replies the lower instance, and the layer being built is put before
  it:** the reply is the tail of `self`.
- **An empty layer drops from the shape,** not from the identity: `e` is an `E`, by its address
  and tag, though E's layer adds no slot.
- **`super` is `yield` that skips the remaining clauses under its own key.** Both then go on down
  the same list. A bare `super` in tail position is a tail call.
- **An instance holds no class slots.** `E.class_method` dispatches on the class tuples: E has
  none, D answers, its `super` goes on to C.

## Destructuring an actor (the user, 2026-12-22)

```brevity
ctor, ... = C              \ a class tuple: its first $ clause
:class_method = C          \ a class slot
ctor, parent = E           \ E's clause, and D
...def = C                 \ the whole class tuple
d, c = e                   \ an instance's layers
:a, :cm = e                \ an instance's named slots
```

- **An actor destructures as its tuple:** a class into its `$` clauses, slots and parents; an
  instance into its layers and its named slots. It makes the model queryable from the language,
  on every target, and is the first step of the build.
- **Reaching a layer isn't messaging it.** `d, c = e` hands out addresses. A superinstance admits
  no incoming call its subinstance doesn't mediate: that constraint is the superinstance's own,
  wired up by `yield`. It is new. Today a layer refuses only an `as` no record backs
  (`unknown_context`, `plover-extend-and-as-2026-11-20.md`) and, by tier, a protected name from
  outside; a public call with no `as` is answered, run as the layer's own (11-20: "Without `as`, a
  call runs as the parent, as a stranger's call does"). Outside that, a layer is reached through the
  Plover `test` key, or by a function of the subinstance's that takes the layer as an argument and
  holds the credentials.

### Follows

- **The credentials are where the code runs.** A message sent from `e`'s code goes `fr: e`, so a
  function taking a layer works called from `e` and fails elsewhere, with no further mechanism.
- **An admitted direct message runs one of two ways:** with `as: e`, C's code for `e` (calling back
  for overrides, as `super` does); without, as the layer's own (the plain `T.f()` of 11-20).
- **An extracted function is bound to `self`:** `:cm = e; cm()` is 2, through D's override.
- **Tier follows the reader:** public slots from outside, protected from inside the family,
  private from the layer alone.
- **Destructuring layers forces them to exist.** A merged local chain has no `c` to hand out, so
  `d, c = e` makes the local/remote gap observable, and may be what closes it.

### An instance adopts its base: the base is a port (the user, 2026-12-22)

- **Securing a superinstance is a question of ownership, not of a check.** A subinstance doesn't
  message its superinstance through the actor tree if it can avoid it: it adopts it, and owns
  the channel. The base is a port (`addresses-are-rooted-at-the-file-2026-12-19.md`).
- **The superclass implements port instantiation** to hand off ownership securely. **The
  fallback is the tree channel:** `$extend`, `as`, relays, as today.
- **`yield` negotiates it under the hood.** The subclass's source doesn't change.

### Follows

- **Vocabulary:** an instance *adopts its base.* "Parent" and "child" stay the actor tree's; the
  superinstance is the subinstance's ported child, and `base` (`base-and-super-2026-11-19.md`)
  already names it.
- **What the port rules give:**
  - Only the adopter reaches the base: "home can't reach in … the adapter is the only way in."
  - The base's self-sends go up to the adopter by "a bare name is my parent's": no `as` claim to
    verify.
  - Ported instances nest one level at each, translating at each boundary: the nested tuple,
    propagating outward.
  - It works across processes: "a file under its host and an instance under its adopter are the
    same data flow."
  - `d, c = e` is safe: `c` is under `e`'s prefix, so a message to it routes through `e`.
- **The override table becomes the port's negotiated interface** (12-19, Open: "what a ported
  instance may reach beyond what it was handed").
- **`yield`'s negotiation:** `$` to the next clause; a constructor answering a port,
  `(a:) -> port { … }`, is adopted; anything else falls back to the tree.
- **The whole-message receiver isn't needed for this.** It may still be wanted for membranes.

### Open

- **Class blocks stay on the tree.** A class is a declared actor shared by its subclasses; `port!`
  would sever it from home. So class-level delegation keeps `$extend` and `as`.
- **Home names can't cross** (12-19). An inherited method replying something of the superclass's
  file (a registry singleton) is a compile error, or a failure at the adapter: a constraint on
  superclass authors.
- **Home can't reach in.** Superclass file code that tracks its live instances can't message a
  ported base.
- **Secure ownership through intermediaries** (the user, later): where porting isn't possible or
  wanted, a way to establish it across the tree channel. Today the tree gives only 11-20's
  vouching (a direct extender speaks for its subtree, `as` checked against its records). Prior art
  to weigh then: a three-party handoff (E's, CapTP's), where an introducer passes a reference the
  recipient redeems with its holder, so no intermediary holds what it carries.

## Open

- **What `d` is:** the instance itself (as on the wire today: a head layer is the instance,
  `:U:1`, and only lower layers have addresses of their own, `svc:T:1`), or a part with an
  address distinct from the instance tuple.
- **A cell slot destructured:** its value, or a ref (`*count = e`).
- **Destructuring a remote actor:** a query on the wire, the dynamic form of the class's service
  doc.

## Open

1. **`X ^ Y` as `(Y, X)`** (the user's thought): whether the two are syntactic equivalents, `^`
   being only the infix spelling of a head-first tuple.
2. **A subclass that adds nothing.** Under (1), `V^` is `(V)`, which collapses to `V`: an alias,
   where `caret-composition-2026-11-19.md` made `U = V^` a new class with its own authority and
   `ty` tag. The user: such a subclass differs only in name, delegating everything. What the name
   would buy is nominal: `k U` refusing actors `V` built, `(x U) -> …` matched apart from a `V`, the
   `:U` tag. It's the fall-through case exactly (`U(x)` answered by `V`'s clause makes a `U`), so an
   address of its own is all it needs: `U = actor { ...V }`, the actor body being addressed, not
   collapsed. Whether that's wanted, and `V^` with it.
3. **The constructor path's `as`, and `$extend`'s table.** Under the binding of `self` below,
   what the override table becomes (a cache of which names go back to `as`, so a remote layer
   answers locally what nobody overrides?), and how the `yield` chain carries `as` from its first
   hop, the instance's identity being fixed before the lower layers exist.

## `self` is bound by delegation (the user, 2026-12-22)

- **Passing control to a layer is explicit delegation, tagged with the instance's identity.**
  `e` receiving `cm` matches in C's layer; the dispatch into it carries `e` as the run context
  (`as` in `plover-extend-and-as-2026-11-20.md`). `super` passes control the same way.
- **`self` is the whole instance tuple,** never the layer whose code runs: binding `this`, as in
  JS, but working when the bound `self` is in another process.
- **Names that go through `self`:** public and protected, functions and cells, so C's code reaches
  D's overrides. `class` follows: it is `self`'s class, read off its address (an instance's address
  is under its class's, `<main>:E:1` under `<main>:E`). So C's `@cm` running for `e` reads
  `E.class_method`: 2.
- **Follows:** private (`#`) names don't go through `self`; they are the layer's own. That is
  what private means against protected here.
- **Delivery is relayed, not sent to the root** (on the wire today, per
  `plover-extend-and-as-2026-11-20.md`, "Grandparents"; `__tests__/classes/extend_remote.test.js`).
  A layer's call back to `self` goes to `fr`, its direct extender, with `as` naming whom to
  resolve for. That extender answers what its subtree overrides and passes the rest on. A parent
  trusts only its direct extender, and `as` is a claim only that extender vouches for; sending
  straight to the root would take a capability for it. So "`self` is the whole tuple" holds in
  meaning, and delivery propagates outward through the nesting, as `yield` does, one hop per
  level on each callback.
- **Registration is the direct extender's too.** `V` sends `T` one `$extend` per class in its
  subtree, `as` naming each (`as: ':W'`), its table the composite of the names any class from
  that one up to `V` overrides, in `T`'s terms. `T` keys its records by `(fr, as)`: it knows what
  to call back for each context without knowing the chain below `V`. A table is a cache of which
  names to send back; a name outside it the layer answers itself.
- **Scotch tape in the current implementation** (found 2026-12-22):
  - **A local chain is merged.** In `extend_remote.test.js`, `W` and `X` are in `V`'s file, so
    `W`'s call leaves as `fr: ':V'`, and "`V` resolves for `W`" happens inside one actor. The
    relay is real only at a file boundary; locally, `as` isn't exercised.
  - **A cell callback's `to` and `as` disagree.** `{ op: '$get', as: ':W', to: ':V:~timeout' }`
    names `V`'s cell and is answered with `W`'s `timeout`: the address says one thing, `as`
    another. Read as the tuple, the target is `self`'s cell, reached through `V`.
  - **Not covered:** a grandchild instance layer (the middle class registering its descendants'
    instance tables and relaying their callbacks; `layers_remote.test.js` is one level), and
    `class` carried through any of it.
