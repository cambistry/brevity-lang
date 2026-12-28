---
created: 2026-12-24
after: the-lowered-tree-carries-each-slot-s-wire-tag
assigned: Chriss-Mac-mini
---
# The lowered tree carries each arg's and cell's wire tag

Split from `the-lowered-tree-carries-each-slot-s-wire-tag` (2026-12-24), which lowered a reply's
slots: each Reply's, Return's and tail value's field carries `slotTag` (src/slot_tags.js), a
lambda its `replyFields`, and each `genTyBody` emits them. notes/codegen-decides-nothing-2026-12-22.md
decision 1, its table "4. A slot's wire tag", the rows still decided in each codegen:

| Rule | js | erl | rs |
|---|---|---|---|
| A slot's tag outside a reply: a Tuple by its shape, else `typeTag`, else the run-time read | `jsSlotTag` | `erlSlotTag` | `rustSlotTag` (`rustArgTag`) |
| A spread's tag | `genPublicFn` (`_ty`, `BvObject.splatTy`) | `genTyBody` (`bv_reduce_ty_`) | `genRustTyBody` (`soleTupleName`'s `splat_ty`, else null) |
| An untagged reply tagged from its value | `genClass` (`_bvTyOf`), `delegatedTyLine` | `makeErlDispatchRet`, `lambdaValueReply`, `genLambdaHandlerInner` | none (`ty_re` left out) |
| A tail value's reply | `tailTy` (a Tuple as `Anything`), `genPublicFn`, `genFnMethod` | `erlTailReply` | `genRustPublicFnCode`, `genRustChildPublicFnCode` |
| A call's arg tags | `argTag`/`argTypeOf`, `genCallTags`, `genSubscribeCall` | `erlArgHelpers`, `erlCallArgTyped`, `genSubscribeCallStmt` | `rustArgSlots`, `genRustFnCallExprBody`, `genRustRemoteDotCallAwait` |
| An arg to an `Anything` or union param | none | `erlDynArgOf` | `rustDynArgOf`, `rustInstanceDynArg` |
| A dependency field's `$set` (`typeHint`) | `genActorFieldSet` | `genLocals` | `genRustLocals` |
| A cell's `$set` and notify | `genActorSet`, `genCellNotify` | `erlActorSet`, `erlCellNotifyLines` | `genRustActorSet`, `rustCellNotifyLines` |
| An OuterSet, a RemoteNew's layers | `genExpr` | `genExprBody` | `genRustExprBody` |
| A cell's, an accessor's, an inspect's reply (`orAny`) | `genClass` | `genGetClauses`, `genSubscribePrologue`, `genChildHandleOp`, `genProgram`, `genBlockInfo` | `genRustDispatch`, `genRustChildDispatch`, `genGetKeyFn`, `genRustProgram`, `genBlockInfoFn` |
| An `$as` clause's reply | `genClass` (run time when dynamic) | none | `handlers.js` (always static) |
| A function value's `%f` profile (`returnShapes`) | shared `fn_signature.js` `fnSignatureForm` | | |
| A Tuple in a dynamic slot keeps its layout | | | `handleTypedBind_Generic`, `genRustTypedBindBody` |

## Work

- Each of these slots carries its tag on the tree, as a reply's does (`slotTag`'s kinds, src/slot_tags.js),
  `[T]` reduced to `T` at every level; each codegen emits it. `jsTyOf`/`erlTyOf`/`rustTyOf` and the
  `*SlotTag`s keep only their emission, or go.
- Where the targets differ today (the table), one answer, tested on every target.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.
