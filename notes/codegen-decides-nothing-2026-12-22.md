# Codegen decides nothing (2026-12-22)

Completes `typed-tree-2026-12-09.md` decisions 1 and 6 and `typed-tree-one-typer-2026-12-12.md`
step 2. Taken with the user from the retrospective of 2026-12-22.

## Decision

1. **A rule is decided once, in the front end.** What a value's type is, which wire tag it goes
   out with, which arm or actor an address names, where a closure's captures live: each is
   settled before codegen, into the lowered tree. Codegen emits what the tree says; it never
   chooses between meanings.
2. **`ty` is the one type field.** Every node and binding has its `ty` from the typer. No pass
   after the typer reads `typeEnc`, `typeNameEnc`, `resultTypeEnc`, `shapeEnc`, `outerTypeEnc`,
   `__asTypesEnc` or `attestedAsEnc`; a type written in the source is read once, by the typer.
3. **One typer.** Validate, `as_check`, the parser and `call_types` read `ty`; none infers a type
   of its own (`inferType`, `inferExpressionTypeEnc`, a scope map of names to kinds).
4. **A missing `ty` is an internal error,** never `'Anything'` (notes/every-name-is-typed-2026-12-08.md).
5. **Each runtime keeps its plumbing, not its decisions.** Routing a message, awaiting a reply,
   holding captures are per-target runtime work; which arm, which tag, which capture set is the
   tree's, read from a table or node the front end emitted once.
6. **It is checked, not trusted.** A test lists what codegen may read of a node; each ticket of
   the work shrinks an allowlist of the reads and choices not yet moved, to none.
7. **No per-target patching of a shared rule** until the work is done: a bug in one is fixed by
   lowering it, or waits.

## Reasons

- Decision 6 of 12-09 was measured as "codegen calls no `inferType`" (done 12-15), while codegen
  went on deciding tags, arms and capture layout per target. About 140 one-shape fixes landed
  12-17 to 12-21; each found the next one place over.
- With `typeEnc` and `ty` both read, a type can be right in one and wrong in the other.
- The reply-shape matrix scores a rule written three times the same as one decided once.

## Where (main 7e0e5e4f6)

Each rule once, with every place that decides it, the field or node that will carry it, and the
ticket that moves it. js, erl, rs: `src/codegen/javascript`, `erlang`, `rust`; shared:
`src/codegen/*.js`. The places the check reads (type fields, `'Anything'` fallbacks, typer calls)
are listed one by one, by function, in `__tests__/codegen/decides_nothing_allowlist.json`
(`node scripts/codegen_reads.mjs`).

### 1. A node's type, read from a field other than `ty`

- 568 reads in 206 functions: `typeNameEnc` 336, `typeEnc` 175, `targetTypeEnc` 18,
  `outerTypeEnc` 14, `paramTypeEnc` 13, `attestedAsEnc` 6, `cellTypeEnc` 3, `returnTypeEnc` 2,
  `resultTypeEnc` 1. By target: rs 374, erl 93, js 80, shared 21.
- 107 calls of a front-end function that reads a type field itself, or through what it calls: rs
  `rustNameTy` (src/shape_holds.js) 86; `replyTy` (src/singleton_classes.js) 4, erl and rs;
  `resolveSuperclassChain` 5 and `withInheritedState` 4 (src/subclass.js, through `super_calls`
  and `service_doc`'s `entries`), each target; `outerNamesFor` 3, `fileOuterNames` 3 and
  `readableNames` 2 (src/outer_reads.js), each target. What codegen calls of `param_defaults`
  (`orderParamsForDefaults`, `isLiteralDefault`) and `type_defaults` (`wireDefault`) reads no
  type field; `held`, `heldTy`, `nameTy` read only `ty` or the tree.
- 33 `'Anything'` given as a type, wherever it stands (a fallback, a default, a conditional, an
  argument, an entry's value, a return, a type field written): js 14 (`tyOf` 4, `genExpr` 4 (3 of
  them `genOneHeld`'s arg, a `$new`'s reply typed), `genFunctionBodyCode`'s `genOneHeld` arg, `tailTy`, `genPublicFn`,
  `genFnMethod`, `genOneHeld`, and the js runtime's `_bv_write_of`), rs 10 (`genRustFnCallExprBody`
  2, `tyOf`, `genRustPublicFnCode`, `genRustChildPublicFnCode`, `genRustAssignFnCall`,
  `handleTypedBind_LocalInstanceVar`'s `rustType('Anything')`, `bind`'s `convertFromValue`, and
  written: `genRustProgram`, `genRustChildMethods`), erl 4 (`tyOf`, `slot`, `erlTailReply`,
  `genChildActorCode`'s coerced child typed), shared 4 (`enc_names.js` `orAny`, `valueFitType` 2;
  `fn_signature.js` `enc`), the browser runtime's `hostTag` 1. One compared (`=== 'Anything'`, a
  `case`, `.includes`), a key, or in a set of names names the type, and isn't counted.
- `oneTy` (src/type_infer.js, which reads `resultTypeEnc` first): rs `genRustExprBody` 3, erl
  `genExprBody` 2.
- Carrier: `ty` on every node and binding. Ticket: `ty-is-the-one-type-field`.

### 2. A bind's path, by whether its type was written

Each target emits a declared and an undeclared `Assign` on paths of their own, and the paths disagree.

| Rule | js | erl | rs |
|---|---|---|---|
| The path, by `declared` | `genFunctionBodyCode` (an untyped chain of its own), `genTypedBindStmt`, `genLocals` | `genLocals` (`declaredBind(s)` checks inside), `genIfBlockBody` | `genRustLocals`, `genRustBranchBind`, `genRustCatchBodyStmt`, the `handleTypedBind_*` branches, `genRustDestructureAssignBody`, `genRustAssignFnCall`: about seven copies |
| A Tuple bound whole, or its one value taken | `branchBindValue`, `genTypedBindStmt`; an untyped tuple written out: `.positional[0]` in `genFunctionBodyCode`, refused in `genLocals` | `oneOfInstance`, `genLocals` | `genRustTypedBindBody`; `analyzeFunctions` takes an untyped one as a Tuple |
| The type of a bind none was written for | `localNames`/`bindLocalName` (shared `local_names.js`, by `declares.ty ?? heldTy`) | `genIfBlockBody` (typed binds only) | `genRustLocals` (`rustNameTy`, else `heldTy`, else `Value`); `inferLiteralType` in the inline paths |
| A literal's type | `types.js` `inferLiteralType` | `types.js` `inferLiteralType` | `types.js` `inferLiteralType` (and validate's `inferLiteralTypeEnc`) |
| A function value lifted | by node kind (`genTypedBindStmt` vs `genFunctionBodyCode`/`genLocals`) | not by kind | not by kind |
| A rebind | `genLocals`'s `seen` gate, untyped only | `getSSANameForAssignment` | `findMutableVars`, `mintRustSsa` |

Carrier: one `Assign`, its `ty` always set and `declared` when written; whole or one value read
from that `ty`. Tickets: `a-bind-is-one-node-its-type-always-set`,
`codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding`.

### 3. A typed bind of a name holding an actor: the actor asked, or the value checked

`n T = c`, `c` an actor (a child, an instance here, a remote) or a value: asked for `T` (`$as`)
or checked (`bv_as`). js `actorAskedAs`, `genTypedBindStmt`; erl `genLocals` (the
`holdsAddress` branch); rs `handleTypedBind_ChildActorRef`, `_RemoteInstanceVar`,
`_LocalInstanceVar` (calls `asDescriptor` itself), `genRustTypedBindBody`. Each sorts the
holder by its own name sets. Carrier: the bind's value lowered by `as_check` to an `AsExpr`
that says which (ask or check) and holds its descriptor. Ticket:
`a-typed-bind-of-a-held-actor-is-lowered-once`.

### 4. A slot's wire tag

| Rule | js | erl | rs |
|---|---|---|---|
| Static or read at run time (shared `ty_tags.js` `isDynamicTy`, `tyMembers`) | `jsTyOf` | `erlTyOf` | `rustTyOf` |
| A slot's tag: a Tuple by its shape, else `typeTag`, else the run-time read | `jsSlotTag` | `erlSlotTag` | `rustSlotTag` (`rustArgTag`) |
| A reply's `ty`: which type each field has, each slot's tag | `genTyBody` (`slotTag`, `fnTag`; only js reads `replySlotType`) | `genTyBody` (`slotTag`; only erl reduces one positional to a bare tag) | `genRustTyBody` (`slotTag`; null sends the reply untagged where js and erl throw) |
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
| A reply's fields (`replyFieldsOf`, src/call_types.js) | `genClass` | `genLambdaHandlerInner` | `lambdaReplyTag` |
| A function value's `%f` profile (`returnShapes`) | shared `fn_signature.js` `fnSignatureForm` | | |
| A Tuple in a dynamic slot keeps its layout | | | `handleTypedBind_Generic`, `genRustTypedBindBody` |

The front end settles part: `lowerFnRefReplies` (`wireTag`, validate), `liveReplies`
(extract_passes), `markForwardedReplies` (`forwardFields`, call_types), `bindTupleSlots`.
Carrier: each wire slot's tag on the lowered tree, static or "read from the value". Ticket:
`the-lowered-tree-carries-each-slot-s-wire-tag`.

### 5. Which arm or actor an address names

| Rule | Where |
|---|---|
| A lambda's, a hole's, a hidden overload's address | shared `send_scopes.js` `markSendScopes`, into WeakMaps (`LAMBDA_AT`, `LAMBDA_OWNER`), not the tree; run by each target |
| A lambda's `@N` | shared `lambda_numbers.js` `nextLambdaNumber`, called in each target's generation order: js `genLambdaArgLabel`, erl `erlGenLambdaArgLabel`, rs `rustLambdaValue` and `handlers.js` |
| The address-to-arm table | shared `send_scopes.js` `lambdaArmRows`, `lambdaArms`, `ownFnArms`, `liftedArms`; emitted by js `genClass`, erl `genProgram` (`bv_lambda_arm_`), rs `genRustProgram` (`bv_lambda_arm`) |
| A class's home address; a dependency's | shared `class_sites.js` `classSites`, `dep_address.js` `dependencyAddressing`, `isDependencyValue` |
| A function value: own arm, rooted, or far (at run time, by the address's form) | js `#selfSend` (`_localFn`, `_callRooted`, `_sel`); erl `bv_fn_op_`, `self_send`; rs `self_send_msg` (`bv_rooted_call`, `bv_own_at`, `bv_lambda_arm`), `bv_call_fn`, `callFnCode` |
| A rooted path's holder (longest prefix) | js `_callRooted`; erl `bv_rooted_at_`, `bv_rooted_send_`; rs `bv_rooted_call`, `bv_rooted_owner` |
| A path under an actor to its arm | js `_armOf`; erl `bv_lambda_op_`, `bv_op_key_`, `bv_op_key_under_`; rs `bv_lambda_arm`, `bv_to_fn_value` |
| The prefix an own value carries | js `ownAddress` (`_own`); erl `erlRootedFn`; rs `rustOwnFn` (`bv_own_fn`) |
| A field-held address's op (`v.ref()`) | js `refFieldInvocation`, `_bv_sel`; erl `refFieldInvocationErl`; rs `refFieldInvocationRust` |

The front end settles part: `FnAddress` (`lowerFnRefReplies`), `assignClosureAddresses`
(extract_passes). Carrier: the arm table, and each function value's node naming its row
(Open, below). Ticket: `the-lowered-tree-names-each-function-value-s-arm`.

### 6. What a call is, by its callee's or receiver's form

| Rule | js | erl | rs |
|---|---|---|---|
| `f(args)`: an own function, a construction, a dependency, a destructured member, a value | `genExpr` (`actorFnNames`, `actorNames`, `constructorCoercions`, `dependencyNames`, `destructuredMembers`) | `genExprBody`, `genFunctionCallExpr` (`actorFnNames`, `isLambdaVar`, `stateVarNames`) | `genRustExprBody` (`lambdaVarNames`, `isFn`, `isUnknownLocalIdent`) |
| A callee holding an address or a closure, tested at run time | `genExpr` (`typeof … === 'string'`) | `genFunctionCallExpr`, `erlCallValue` (`is_binary`) | `bv_call_fn` |
| A callee typed `Actor` is a `$new` | `genExpr` (`nameTy`) | none | `genRustExprBody` (`rustNameTy`) |
| An overloaded constructor's clause | shared `constructor_clauses.js` `constructorClause`, called by each: an arg's type `a.ty ?? literalsType(a)`, a clause taken by `assignable` against its params' `typeEnc` | | |
| `x.m()`: plover, chain, class member, remote, child, local instance, held | `genExpr` (`isChainReceiver`, `destructuredClasses`, `childActorVars`, `localInstanceVars`, `remoteInstanceVars`); the entry's owner (`#_wireOwn`) | `genDotCallAwait` (`isPloverAddressed`, `heldInstance`, `holdsAddress`, `refCellTypeIsSelfBearing`) | `heldInstance`, `holdsAddress`, `genRustExprBody` |

The front end settles part: `outerFnCall`/`outerLevel` (outer_reads), `inheritedCall`
(singleton_classes), `call.plover` (plover.js `lowerRemoteCalls`), `wireTarget`
(public_classes), `ActorValue`. A receiver's class is `the-receiver-lookups-still-matching-one-type`'s;
what the call is, the lowered tree's. Carrier: each call node names its kind and target. Ticket:
`the-lowered-tree-names-each-call-s-kind`.

### 7. A closure's captures, and where they live

| Rule | js | erl | rs |
|---|---|---|---|
| Which names are captured | `collectFreeVars` | `erlCollectFreeVars` (also walks `while`) | `rustLambdaValue` (`boundOutside`), `findFreeVarsSimple` (inlined functions) |
| Filters at each site (`selfName`, own functions, refs) | `genLambdaArgLabel`, `wrapWithCapture`, `genFunctionBodyCode`, `genTypedBindStmt`, `genLocals`, `genLiftedLambdaBind` | `genLocals`, `erlGenLambdaArgLabel` (only it drops refs) | `rustLambdaValue` |
| Lifted to an arm, or kept inline | `lambdaUsesOuterRefs` | `erlLambdaUsesOuterRefs` (a different test) | `analyzeFunctions`, `genRustLocals` (overloads, recursion, use) |
| A captured cell: live, or as it held | live (a shared box) | as it held (`erlCaptureSource`) when bound; live (`ref_m`) as an arg | live (`self.refs`, `lambdaCells`) |
| Snapshot at bind, restored per send | `snapshotCaptures`, `restoreCaptures` | `erlRestoreCaptures` (regenerates the source at the call: the value at call time) | written once at the bind |
| A capture's type | `captureTy` (shape_holds) | `erlCapture` | `rustNameTy`; `handlers.js` reads an unknown one as an Integer |
| An appended overload's captures | `genTypedBindStmt`, `genLocals` | `genLocals` | `genRustLocals` (`captures: []`: dropped) |
| A name bound more than once, captured | none | none | `analyzeFunctions`, `findMutableVars`, `substituteCaptures` |
| A function's own cells saved and restored per call | none | shared `own_cells.js` `ownCellNames` | `ownCellsByOp` |
| Which functions replay when a cell is set | shared `ref_captures.js` `capturedRefs`, its map rebuilt in js `genClass`, erl `genProgram`, rs `genRustProgram` and `handlers.js` |

The front end settles part: `markOuterReads` (`outer`), `names.js` bindings, and
`settleClauseCalls` (parser), which already finds an overload clause's captures. Carrier: the
closure construction node (Open, below). Ticket: `a-closure-construction-is-one-node`.

### 8. What a call replies, asked in codegen

`returnShapes` (src/return_shapes.js) on a lambda given to a List function: js
`genLambdaAwareFnArg`, erl `erlEachCall`. Carrier: the lambda's `ty`. Ticket:
`one-answer-to-what-a-call-replies`.

### Front-end typers

validate's `typeEnv` and `inferType`; `inferExpressionTypeEnc` in validate and `as_check`;
`settleSortFunctions`'s scope (parser). Tickets: `validate-s-body-checks-read-ty`,
`the-front-end-types-once`, `the-receiver-lookups-still-matching-one-type`.

## Open

- **The lowered tree's node for a function value's arm** (proposed, the user's to decide).
  `FnAddress` (`lowerFnRefReplies`) already stands for a named function as a value; it grows to
  every function value, lambdas included, after the typer:
  `{ type: 'FnAddress', at: ':g:@0', arm: 0, ty }`, `arm` a row of the program's one table,
  `ast.arms: [{ at, owner, op, ty }]` (`owner` the actor or class whose arm answers, `op` its
  selector, `@N` or a name). `@N` numbered once, in source order per actor, past the lifted
  ones (what `reserveClosureSelectors` and `nextLambdaNumber` do per target today);
  `markSendScopes`'s addresses written into it, not into WeakMaps. Each target emits the table
  as data and routes by it: an exact `at`, or a rooted instance's path (`:~Box:1:@0`) by its
  class's row. The instance token is the run-time part, and the only one.
  A call through a value reads its callee's `ty` and the table, and tests no form.
- **The lowered tree's node for a closure construction** (proposed, the user's to decide).
  `{ type: 'Closure', site: ':g:@0', fn, captures: [{ name, binding, ty, by }], ty }`, made
  once in the front end where a lambda that captures stands, from the bindings (`names.js`),
  in place of the three free-variable walks and their filters. `by` is `value` (copied when
  made) or `cell` (a captured cell, read live): one answer where the three targets give two.
  Lifting is then each target's way to run a construction, decided by nothing on the node.
  Two questions with it:
  - **A construction's identity.** notes/lambda-address-2026-11-30.md gives a lambda one
    address, its site's; constructions from one site with different captures then share it.
    Either a construction is addressed under its site (`:g:@0:3`) or the site's one address
    holds its captures per holder (`closures-from-one-site-share-their-captures` is parked on
    this).
  - **Own cells saved and restored per call** (`ownCellNames`) and **replays on a cell set**
    (`capturedRefs`) read from `captures` with `by: 'cell'`, or each as a list of its own on
    the function.
