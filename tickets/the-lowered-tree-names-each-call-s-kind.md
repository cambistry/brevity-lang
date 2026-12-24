---
created: 2026-12-22
blocked: design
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

## Blocked

Central design (addressing, what an actor is): no default taken. Nothing is done; no branch.
notes/codegen-decides-nothing-2026-12-22.md names the carrier ("each call node names its kind and
target") but not its kinds or its shape, and its Open section has no proposal for it.

**The question.** What kinds does a call node name, and what is its target?

Leaning, for the user to accept or change:

- `f(args)` (`FunctionCallExpr.call`): `own` (this actor's function, or an enclosing one's:
  `outerLevel`), `construct` (a class here, its overload's clause), `dependency` (`$new` to its
  address), `member` (a destructured member: its service and op), `value` (a function value or an
  address, its arm read at run time). A callee typed `Actor` is a `construct` sent `$new` on every
  target (js and rust do; erlang doesn't).
- `x.m()` (`DotCallExpr.call`): `plover`, `chain`, `member` (a class member, `inheritedCall`),
  `remote` (an address: a dependency's instance, a remote cell), `instance` (one made here, held
  in any name or cell).
- **The open point:** whether `child` stays a kind of its own. Today js and rust reach an
  in-process child by its handle (`#childSend`, `child_x_dispatch`), and erlang by a pid or inlined
  handler. Leaning: no. An instance is one kind, and how a target reaches one it holds in process
  is that target's representation, read off the value, not a rule (as `#askAs` does for `$as`,
  `a-typed-bind-of-a-held-actor-is-lowered-once`).
- Target: the callee's binding (`own`, `member`, `value`), the class (`construct`), the
  dependency's address (`dependency`), the receiver's binding and its class from
  `receiverClassesBy` (`instance`, `member`).

Next once answered: write the kinds into a note, then lower them in a pass after `as_check`,
contract `call`, and remove the name sets listed above, one target at a time.
