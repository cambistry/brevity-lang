---
created: 2026-12-09
depends_on: validate-s-body-checks-read-ty, ty-is-the-one-type-field, the-tree-contract-and-its-check
assigned: Chriss-Mac-mini
---
# The receiver lookups still matching one type

Follow-up of `one-lookup-for-a-receiver-s-class` (2026-12-09). That ticket's survey (its
`## Survey`) found about 45 places that map a receiver to its class. It moved the ones its cases
reach onto `receiverClassesBy` (src/receiver_classes.js: an encoded type's classes, a union by its
members, null dropped), each keeping its own way of naming a member's class: validate.js
(`resolveObjType`, `resolveCall`, `forwardFrom`, `valueTypeOf`'s call, the constructor-arg
requirements; `localActorTypes` gone), call_types.js (`markCallResultTypes`,
`markForwardedReplies`), as_check.js (`onUntyped`), enc_names.js (`classOfNullable`, read by js,
rust and erlang), rust (`instanceReceiverClass`, `heldActorValue`), erlang (`heldInstance`,
`mayHoldBuiltActor`).

Still matching one type exactly, so a union or a nullable receiver gets no class there:

- src/validate.js: `classMethods` where it's called with a receiver's type but not through
  `valueTypeOf` (`destructureSlots`, `forwardedShapes`, `typeLambdaParams.subSlots`),
  `lowerCellMemberReads.classOf`, `inferExpressionTypeEnc`.
- src/call_types.js: `markFieldTypes.fieldOf`.
- src/effects.js (`typeNamer`, `instanceOf`, `scope.instances`), src/chains.js
  (`checkChainReceivers.classOf`), src/bare_calls.js (`lowerBareMemberCalls` `actorLocals`),
  src/public_classes.js (`inferActorParams.classOfArg`), src/type_patterns.js
  (`lowerActorKeys.classOf`), src/type_namespaces.js (`actorVars`, `classOf`, `memberClass`),
  src/type_paths.js (`classOfValue`, `classOfType`).
- js codegen: `childActorVars` (statements.js), `ofClass` (expressions.js).
- rust codegen: `classParams`/`classParamsOf` (a param of a union is held as an actor, sent to
  by `bv_held_send`, not called on its class), `selfSpawnedRefs` binds, `isStateChildCall` (a copy
  of `heldInstance`'s cell part).
- erlang codegen: `classParams`, the cell check at expressions.js (`genErlRefCellSelfDispatch`'s
  caller: `classNameOf`, no null), `selfSpawnedRefs` (a Set, no class), and
  `selfSpawnedClassMap`, written and never made (dead).

Want: each moved onto `receiverClassesBy` (or removed where another lookup now covers it), with a
case for each that a union or nullable receiver reaches, a runtime test on every target.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.
