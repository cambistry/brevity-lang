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

## Where (origin/main 2026-12-22)

- Codegen reads `typeEnc`/`typeNameEnc` 829 times (js 66, erlang 71, rust 272, shared 420), `.ty` 149.
- `'Anything'` fallbacks in codegen: 19.
- Wire tags: `ty_tags.js` (`isDynamicTy`, `wireTypes`), `genTyBody` and `tyOf` in each target.
- Address to arm: js `_armOf`/`_sel`/`#dispatch`/`_callRooted`, erlang `bv_lambda_arm_`/`bv_fn_op_`/
  `bv_rooted_*`, rust `bv_lambda_arm`/`bv_rooted_*`.
- Captures: js `#_caps`/`snapshotCaptures`, erlang `bv_caps_`/`erlRestoreCaptures`, rust `__caps`.
- Front-end typers: validate's `typeEnv` (59 uses) and `inferType`; `inferExpressionTypeEnc` in
  validate and `as_check`; `settleSortFunctions`'s scope (parser).

## Open

- The lowered tree's node for a function value's arm, and for a closure construction: their shape
  is the inventory's to propose, the user's to decide.
