---
created: 2026-12-24
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag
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

## Decisions (2026-12-28, built)

- **Where each tag lives** (src/slot_tags.js, each in src/tree_contract.js with a `front` test in
  `__tests__/front/values/slot_tags.front.test.js`):

  | Field | Node | What it tags |
  |---|---|---|
  | `slotTag` | `stateVarDecls` entry (`Cell`) | its cell; `parentView`'s hidden cells carry their param's |
  | `slotTag` | `Param` | each function's, class's and constructor's param, a setter's included |
  | `slotTag` | `CellNotify` | the cell's tag, on each notice |
  | `slotTag` | `ExprStatement` | a body's last expression; a subscription callback's too |
  | `slotTag` | an arg object (`Arg`) | a message's args; a grant by its ref type (`*Text`) |
  | `argTags` | `FunctionCallExpr` | an own call's args; a NamedArgsBag's by its keys; `callArgObjects` gives them as arg objects |
  | `slotTag` | `ActorFieldSet` | a dependency's field set: a name's binding type, else `heldTy` |
  | `slotTag` | `OuterSet` | the enclosing cell's tag |
  | `slotTag` | `AsClause` | `$as`'s reply: the type's text; a union's read off the value; none for a negated clause |
  | `slotTag` | `ServiceCoercion` | a coercion held as a cell |
  | `replyAs` | `DotCallExpr`, `DotAccessExpr` | a member reply read as its type, where that is one type |
  | `valueTag` | `Function` | a one-expression function's value |
  | `heldTag` | `FunctionCallExpr` (`$new`) | the new actor a construction replies |
  | (static) `slotTag` | a `RemoteNew` arg | a remote layer's arg: the param's text, a generic's or shape's tag |

- **One answer where the targets differed:**
  - An overload cell takes the overload's static tag, not the shape read off its value. That is
    the reply slot's tag (`tuple_wire_tag`, `tuple_held`, `overload_values`).
  - A `()` tail is static `[]`, not read off the value (`readonly_param`, `outer_reads`).
  - A `use!` is its dependency's value, typed by it (src/carried_ty.js). `use_bang`'s step goes
    from `ty: null` to `ty: './extra'`, as plain `use` gives.
  - Rust's own-call arg tags narrow by `heldTy`, as js's and erlang's do (`nullable_reads`,
    `live_text_values`).
  - A plain OuterSet carries its cell's static tag on erlang and rust, where `main` read it off
    the value at run time. A union cell's is read off the value on every target.
  - Erlang's `$as` of a union replies its value's tag (`"Integer"`), as js does, not the union's
    text. New step in `keywords/self_as`.
- **A body ending on a bind or a set** gets no tag. Lowering ends every function body with its
  `ImplicitReturn`, so js's path for it never runs: over the whole test corpus it fired 0 times.
  It throws now, where it once retagged by type.
- **Rust's value conversion for an OuterSet** goes by the cell's type, or by the value's own where
  the cell's is a union. It builds the Rust value; it is not a tag. On `main` the conversion
  didn't compile (a `&str` where a `Value` goes): see `outer_writes`'s `@either!`.

## Done (2026-12-28)

- Cells, params, notices, tails, own-call and message args, field sets, OuterSets, `$as` replies,
  coercion cells, member replies, one-expression functions, constructions and remote layer args
  carry their tags on the tree (the table above). Each codegen emits them by its one emitter
  (`jsTag`, `erlTag`, `rustTag`). Gone: `jsSlotTag`, `jsTyOf`, `rustSlotTag`, `rustTyOf`,
  `rustArgTag`. `erlSlotTag` stays only in the rows below that are filed.
- Contract: the fields above, each with a contract change (`contract.front.test.js`) and a
  printer case.
- `decides_nothing_allowlist.json`: five `grantOf` reads given up. js's `send` read of `owner` is
  renamed `sent`.
- `syntax/mutation`: the corpus's new sources moved the seeded sample onto a mutant inside a
  comment. The fault was the test's segmenter: a string's text ran on into the `\` comment after
  it. A string's segment now ends at its closing quote.
- **Split, not done here:** `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`
  (top of Queued) takes the table's rows still decided per target: an untagged reply tagged
  from its value (`genClass`'s `_bvTyOf`, `delegatedTyLine`; erlang's `makeErlDispatchRet`,
  `lambdaValueReply`, `genLambdaHandlerInner`); an arg to an `Anything` or union param
  (`erlDynArgOf`, `rustDynArgOf`, `rustInstanceDynArg`); rust's Tuple in a dynamic slot
  (`handleTypedBind_Generic`, `genRustTypedBindBody`). Also what this branch found:
  - erlang `erlEachCall`'s `{ty}` arg tags (`erlCallArgTyped`'s fallback, `erlSlotTag`);
  - js `ObjectConstructor`'s `positional_types`/`named_types` (`slotText`);
  - rust's own-call lambda and tuple args read off the value;
  - `inferLiteralType` per target.
- **The tail value found per target** (five copies): `a-body-s-trailing-statement-as-its-value-is-decided-once` (To Do), whose rule it is.
- **The spread's tag** (erlang's `bv_reduce_ty_` static, js's and rust's by value) is left to
  `several-values-take-the-spread-and-the-pipe-spreads-a-tuple`, which reshapes spreads.
- **The `%f` profile:** already decided once, in the shared `fn_signature.js`. Nothing per target.
- **Filed:**
  - `a-write-to-a-cell-with-no-setter-is-dropped-silently` (Exterminate): a union cell has no
    setter, so a class's `either <- "a"` is dropped, on `main` too.
  - `a-tuple-cell-s-spread-return-fails-on-every-target` (To Do).

### Probed

Corpus: every multi-line template in `__tests__`, compiled on each target, `main` (d7a46365f)
against the branch. 21 js, 31 erlang and 47 rust outputs differ. Each is a row of the decisions
above, or a test source the branch adds or edits. Compile errors are the same set (6940).

Run (`tk.bv`, `tp.bv`, built and sent messages; `main` beside the branch):

| Shape | js main / branch | erlang main / branch | rust main / branch |
|---|---|---|---|
| a cell write by a param, `@n <- v` | same | same | build fails (below) / ok |
| a union cell's write and read, `@getE` | `Text` / same | same | build fails / `Text` |
| an own call, union param, `twice("u")` | `Text` / same | same | build fails / `Text` |
| an own call, named arg, `f(k: 2)` | `Integer` / same | same | build fails / `Integer` |
| a lambda's call, `g(4)` | `Integer` / same | same | build fails / `Integer` |
| a tail past a guard | `Integer` / same | same | build fails / `Integer` |
| a class's write to the file's cell, read back | `6`, `Integer` / same | same | build fails / same |
| a constructor's published param, `b.label` | `Text` / same | same | build fails / `Text` |
| `$as` of a union, `Integer \| Decimal` | `Integer` / same | `Integer \| Decimal` / `Integer` | build fails / `Integer` |
| a cell read by the test harness, `either`, `n` | same | same | build fails / same |
| a class's write to a union cell, `either <- "a"` | builds | builds | build fails (`&str` for `Value`) / builds |
| a tuple cell replied whole, `{ pair }` | `[3,{a:"c"}]`, its shape / same | same | same |
| a tuple cell spread, `return ...pair` | `error` / same | build fails (`Pair` unbound) / same | build fails (`pair` not in scope) / same |

Rust's `main` builds the whole probe file or nothing, so every rust row on `main` fails, on the
union cell's write alone. The spread fails on `main` and the branch alike, and is filed.
Not probed by run: a remote layer's args (`super(…)` for a parent in another file) and a coercion
held as a cell. Both are compiled in the corpus and run in their tests (`wrapped`, the
`super` tests), on all three targets.
