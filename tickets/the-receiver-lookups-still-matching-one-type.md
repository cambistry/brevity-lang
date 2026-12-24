---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-receiver-lookups-still-matching-one-type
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

## Decisions

- **Codegen places go to `the-lowered-tree-names-each-call-s-kind`** (default, 2026-12-24). js
  `childActorVars`/`ofClass`, rust `classParams`/`selfSpawnedRefs`/`isStateChildCall`, erlang
  `classParams`/the cell check/`selfSpawnedRefs`: a codegen deciding a receiver's class is the
  per-target copy notes/codegen-decides-nothing-2026-12-22.md forbids patching, and the rust and
  erlang ones are allowlisted under that ticket already. This ticket takes the front end's lookups.
- **The survey above is stale** (on main f74163ecc): `classMethods`'s receiver callers
  (`destructureSlots`, `forwardedShapes`, `subSlots`), `forwardFrom` and call_types'
  `markFieldTypes.fieldOf` are gone. `inferExpressionTypeEnc` types a construction, not a
  receiver; left.
- **A type through a union of several classes is refused** (`b::T`, `b Box | Bin`): their `T`s
  are different types, so no one class's is meant. Through a class or null, it's that class's.
- **A union's member** (bare read, cell member, entry) is lowered where every class has it; its
  type is each class's, their union where they differ. A discarded read is an error where any
  class gives a value; a call is untracked only where it is so in every class, and might write
  where any class claims it.

## Done

Each front-end lookup reads its receiver's classes through `receiverClassesBy`:

- `typing.js` `field`: a union of instances reads each member's field and joins them (the typer
  typed nothing for `b.who` on `Box | Bin`).
- `validate.js` `lowerCellMemberReads`: a cell's classes, lowered where each has the function.
- `bare_calls.js` `lowerBareMemberCalls`: `actorLocals` holds each name's classes; `memberType`
  joins a member's type across them.
- `type_patterns.js` `lowerActorKeys`: a param's or bind's written type, encoded, opens by keys
  when it holds an actor of our classes.
- `type_namespaces.js`: `classesOf`/`memberClasses`; an entry read checks every class has `@[…]`.
- `type_paths.js` `classOfType`: one class from a union with null dropped.
- `effects.js`: `instanceOf`, `scope.instances` and `purportedFunctions`' `known` hold lists;
  `methodParams` gives each class's params, each checked; untracked, claimed, discarded-value and
  the self-return warning read every class.
- Not moved, by reading: `chains.js` `checkChainReceivers` and `public_classes.js`
  `inferActorParams.classOfArg` track only an untyped bind of a construction, always one class (a
  typed receiver's chain is the typer's, which refuses it on a union as on one class).

Tests: `__tests__/classes/receiver_union_members.test.js` (js, erlang, rust, browser: 16 passed);
`__tests__/front/classes/receiver_class.test.js` (a discarded read, an entry where a class has
none, a type through a union). Corpus codegen (4055 sources × 3 targets) identical to main. js
smoke 8560 passed. No contract fields added: the lowered nodes are DotCallExprs already contracted.

Filed: `an-actor-s-key-opened-and-replied-bare-is-defined` (top of To Do), a gap main has on one
class too.

### Probed

Receivers `Box | Bin` (union) and `Box | null` (nullable, after a `== null` guard); a param unless
said. Compiled on js, erlang, rust; branch runs from the runtime test.

| Shape | main js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `b.who` bare, union | error: reply has no type (all) | `'box'`, `'bin'` (all, run) |
| `b.n` bare cell, union | error: reply has no type (all) | `2` (all, run) |
| `b.who` bare, nullable | ok | `'box'`, `'none'` (all, run) |
| cell `*Box \| Bin`, `held.who` | error: reply has no type (all) | `'bin'` (all, run) |
| cell `*Box \| null`, `heldNullable.who` | js, rust ok; erlang error: Unsupported DotAccessExpr on RefRead | `'box'` (all, run) |
| `:n = b`, union / nullable | error: 'n' needs a type (all) | `2`, `1`, `0` (all, run) |
| `b["k"]`, union / nullable | error: No type for this IndexExpr (all) | `'bin k'`, `'box k'`, `'none'` (all, run) |
| `b::T(a: 3)`, nullable | error: Can't tell the class of 'b' | `3` (all, run) |
| `b::T`, union | error: Can't tell the class | same refusal (front test) |
| `b.who()` discarded, union / nullable | compiles (missed) | refused as on one class (front test) |
| `b.bump!()` in a reader `f`, one / union / nullable | refused | refused |
| `b.put!(*s)`, a grant, one / union / nullable | ok | ok |
| `b.mk!().bump!()`, a chain on a value, one / union | refused (typer) | refused |
| `:n = b; return n`, one class | error: 'n' is not defined | same: filed `an-actor-s-key-opened-and-replied-bare-is-defined` |

Not probed: a union across a dependency's class and one of ours; a lambda local of a union type.
