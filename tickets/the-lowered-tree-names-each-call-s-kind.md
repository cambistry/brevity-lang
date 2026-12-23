---
created: 2026-12-22
depends_on: ty-is-the-one-type-field, the-tree-contract-and-its-check
assigned: Chriss-Mac-mini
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
