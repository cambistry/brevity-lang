---
created: 2026-12-22
blocked: design
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-lowered-tree-names-each-call-s-kind
---
# The lowered tree names each call's kind

notes/codegen-decides-nothing-2026-12-22.md decision 1, its "Where" rule 6. Found by
`codegen-decides-nothing-inventory-and-its-check`. Beside
`the-receiver-lookups-still-matching-one-type` (a receiver's class) and
`the-lowered-tree-names-each-function-value-s-arm` (a function value's arm).

What a call is, by its callee's or receiver's form, is decided in each codegen by name sets of
its own:

- `f(args)`: an own function, a construction, a dependency, a destructured member, a value.
  js `genExpr` (`actorFnNames`, `actorNames`, `constructorCoercions`, `dependencyNames`,
  `destructuredMembers`); erl `genExprBody`, `genFunctionCallExpr` (`isLambdaVar`,
  `stateVarNames`); rs `genRustExprBody` (`lambdaVarNames`, `isUnknownLocalIdent`).
- A callee holding an address or a closure, tested at run time: js `genExpr`
  (`typeof … === 'string'`), erl `erlCallValue` (`is_binary`), rs `bv_call_fn`.
- A callee typed `Actor` sent `$new`: js and rs, not erl.
- An overloaded constructor's clause: shared `constructor_clauses.js` `constructorClause`.
- `x.m()`: plover, chain, class member, remote, child, local instance, held. js `genExpr`
  (`childActorVars` and `wrappedChildParams` js only), erl `genDotCallAwait`, rs
  `heldInstance`/`holdsAddress` (erl and rs each their own copy).

The front end settles part: `outerFnCall`/`outerLevel`, `inheritedCall`, `call.plover`,
`wireTarget`, `ActorValue`.

## Work

- Each call node names its kind and target, written once in the front end from the callee's
  binding and `ty`.
- Each codegen emits by it; its name sets for sorting calls go.
- A runtime test on every target for each kind where today's targets disagree.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Decisions

2026-12-24, with the user:

1. **Every call is a message to an address:** `to`, an op, its args. No kinds sorted by the
   call's written form. An own function, an enclosing actor's, an instance, a dependency, the
   host, a function value and a `use` member (`use :get = svc`) are each a message to an address.
   Anything local is an address as well as anything remote (notes/function-value-arms-2026-12-23.md
   decision 5: every function value is its rooted address).
2. **The address is static or a value.** A static one is written out whole in the front end,
   as `call.plover` (src/plover.js `lowerRemoteCalls`) does for remote calls today: that lowering
   is carried to every call. A value's address is read at run time, from a binding whose `ty` the
   tree carries.
3. **A construction is an op, `$new`,** sent to a class in this program, a dependency's
   address, or a value typed `Actor`; not a kind.
4. **Inside or outside is the lowered tree's,** universal across targets: inside, under this
   actor, run in its turn; outside, a message whose reply is awaited. An enclosing actor's
   function (`outerFnCall`/`outerLevel`) is outside, at the enclosing actor's address. A value's
   address is settled at run time by the same rule.
5. **An inside call's reply is the same data as an outside one's:** the same tuple, the same
   `ty`. Calling or replying to the host is no different, from a data-flow view, from any other.
6. **A direct call to an inside address is the local-call optimization** (a later epic): it may
   change how a call is delivered, never its reply. Until then every target sends inside calls
   as messages too.

Next: write the decisions into a note (codegen-decides-nothing's call rule), then lower `to` in a
pass after `as_check`, contract its fields, and remove the name sets listed above, one target at
a time.

## From `the-receiver-lookups-still-matching-one-type`'s review (2026-12-24)

That ticket (its decision 1) left the codegen copies of a receiver's class to this one: each
matches one type exactly, so a union (`b Box | Bin`) or a nullable (`b Box | null`) receiver gets
no class there. Most aren't on the allowlist under their own names:

- js: `childActorVars` (src/codegen/javascript/statements.js), `ofClass` (expressions.js).
- rust: `classParams`/`classParamsOf` (a param of a union is held as an actor, sent to by
  `bv_held_send`, not called on its class), `selfSpawnedRefs` binds, `isStateChildCall` (a copy of
  `heldInstance`'s cell part).
- erlang: `classParams`, the cell check at expressions.js (`genErlRefCellSelfDispatch`'s caller:
  `classNameOf`, no null), `selfSpawnedRefs` (a Set, no class), and `selfSpawnedClassMap`, written
  and never made (dead).

Each reads the receiver's class from the lowered tree, as the front end now finds it through
`receiverClassesBy` (src/receiver_classes.js): a union's each class, null dropped.

## Decisions on the address (2026-12-26, with the user)

`notes/every-call-is-a-message-2026-12-24.md` (on the branch) holds decisions 1 to 6;
`notes/bare-is-outside-self-2026-12-24.md` settles its open items 1 and 3.

7. **An own function's call is to self,** its op the function's path (`~two`), in a file, a
   singleton, a class or an instance alike. A function value `#<:two>` called is that message.
8. **A class's own function, called in its code, is to self** too: self is the actor whose code it
   is, an instance included. No binding of itself.
9. **One field, `to`, on every call:** `{ kind: 'static' | 'value' | 'self', … }`. `call.wire`
   (src/wire.js) is folded into it, not kept beside it. How self is spelled on the wire (`to: ":"`
   or none) is the note's open item and doesn't hold this up: each runtime sends a self call as it
   does today.

Next: the pass after `as_check` writing `to` on every call (FunctionCallExpr, DotCallExpr, FnRef
calls), `call.wire`'s readers moved onto it, its contract fields and `front` tests; then each
target emits by it, one at a time, its name sets removed (the lists above).

## Blocked (2026-12-26)

Decisions 7 to 9 are in `notes/every-call-is-a-message-2026-12-24.md` (on the branch). Mapping
every call form to `to` (js `genExpr`'s `FunctionCallExpr` branch, read in full) left three that
none of `static`, `value`, `self` settles yet (central: addressing):

1. **An actor of this program, addressed statically:** a class constructed (`Box(1)`, `$new`),
   an own singleton (`Counter.inc()`; wire.js today makes it a `value`). Options: `static`
   naming its declaration (`{ kind: 'static', actor: 'Box' }`), its wire spelling left to
   bare-is-outside-self's open item; or a `value` read off the name's binding. Leaning: `static`
   naming the declaration.
2. **An enclosing actor's function** (`outerFnCall`, `outerLevel` n; js `#_up(n)`): `self` n
   levels out (`{ kind: 'self', up: n }`), or `static` naming the enclosing declaration. An
   instance's enclosing actor is a run-time value that no binding names. Leaning:
   `{ kind: 'self', up: n }`.
3. **`class(args)`:** `$new` to self's class, which a subclass's instance replaces at run time
   (js `this.constructor`). Options: `{ kind: 'self', class: true }`; or `static` naming the
   class declaration (wrong for a subclass's instance). Leaning: `self`, `class: true`.

Scope: once these are settled, this ticket is the front end. A pass after `as_check` writes
`to` (and the wire op) on every FunctionCallExpr, DotCallExpr and FnRef call. `wireCall`'s
address is folded into it, and its readers (validate, outer_reads, flatten_classes, and each
codegen's `isWireAddressed`) move onto it. Then its contract fields and `front` tests. Each
target then emits by `to`, its name sets removed, as a ticket of its own: about 90 reads on js,
100 on erlang and 130 on rust (scripts/codegen_reads.mjs), each split filed in Queued behind
this one.

### Response to blocker (2026-12-26, with the user)

1. **An actor of this program is a `static` address, naming its declaration.** `Box(1)` goes to the
   class `Box`, a declared actor that exists before any instance (an-actor-is-an-addressed-tuple
   12-21: "A class is a declared actor shared by its subclasses"); the new instance's address is
   the reply. Within a file the name resolves lexically (bare-is-outside-self), so the compiler
   knows which actor it names. Its wire spelling is still the note's open item. The op stays
   `$new` for now (12-21's empty op `$` isn't taken up).
2. **No addressing by levels: what is outside self has a name.** An enclosing actor's function
   or cell (`helper(n)`, `k` in a class declared in `W`'s instance body) is `static`, addressed by
   the bare name: `{ kind: 'static', name, owner: <its declaration> }`. Which instance answers
   is settled at run time by resolving outward, as for any bare name. That leans
   bare-is-outside-self's open item 1 to "the name as written, resolved outward at each self".
   A runtime's walk up the creation chain (js `#_up(n)`) is delivery, worked out from `owner`,
   not part of the address.
