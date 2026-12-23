---
created: 2026-12-15
assigned: Chriss-Mac-mini
blocked: design
---
# Codegen reads a param's and a bind's type from its binding

Follow-up of `typed-tree-codegen-reads-only-ty`, which took every target off its type envs and its
receivers found by form, but left validate's copies of the typer's types in place.

Today validate writes what the typer found onto the tree, and every target (and validate after
it) reads it there:
- `typeLambdaParams` (src/validate.js): a lambda param with no type written takes its binding's
  (`p.typeEnc = p.declares.ty`);
- `typeUntypedBinds` and `typeBind`: a first bind of no type written, of a value a rule types or a
  tuple written out, becomes a `TypedAssign` of the typer's type (`typeInferred`), and `typeItem`
  so for a destructure's items.

About 136 reads of `typeEnc` in codegen, and every target's `TypedAssign` path, take those as
written types.

Want: each reads the binding's type (`declares.ty`, `nameTy`), a bind of no type written stays an
`Assign`, and the copies go. Gate as the parent's: generated code identical per target over the
matrix, or each difference a report row turned green; the reply-shape report no row worse;
`npm run test` green. Beside `validate-s-body-checks-read-ty`, which is validate's side.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Blocked

**Question: what chooses a bind's typed path once `typeInferred` goes?** Since
`a-bind-is-one-node-its-type-always-set` and `declared-marks-only-a-written-type` landed, every
bind is one `Assign` with its type set, and the targets' typed paths are keyed on `typedBind`:
`declared`, or `typeInferred`, the hidden mark `typeBind` (src/validate.js) sets on a bind of no
type written whose value a rule types (`INFERRED_BINDS` of data type, a tuple written out;
notes/untyped-binds-take-their-value-s-type-2026-12-02.md: "decoded and tagged as one with the
type written"). The review of `a-bind-is-one-node…` says the flag goes.

Tried (scratch, discarded): codegen's `typedBind` keyed on `declared` alone, whole-or-one read
from the binding (`bindTy(s) === 'Tuple'`, a `shape_holds.js` helper beside `nameTy`).
- js: 1 failure (`bind_value`: a branch's last bind gave null when untyped; fixed by every bind
  setting the branch's value), then green.
- erlang: 1 failure (`rest_param_whole`, `v = allOf(x, "y")` taken as one value; fixed by the own
  call's bind reading `bindTy`), then green.
- rust: 340 failures in 16 files (`inferred_locals`, `if`, `reply_shape_runs`, `ref`,
  `return_shapes`, `instance_failure`, …), mostly `E0308`: rust's untyped path binds a `Value`
  where the typed path binds the native type. The inference is load-bearing there.

Options:
- **A. One path: every bind takes the typed path,** its type its binding's `ty`, in every target
  (the carrier of notes/codegen-decides-nothing-2026-12-22.md §2). The untyped paths' cases
  (a function value, an actor, a literal, a destructure's source) fold into it, per target; rust's
  ~7 copies most of all. Generated code changes widely; gate by the matrix. Large: likely its own
  ticket, or this one split.
- **B. The front end's mark stays, renamed and contracted** (`Assign.typed`, say: "decoded as its
  type"), codegen reading the type from the binding (`bindTy`) and never `typeNameEnc` for a bind.
  Small; generated code identical. Leaves two paths per target, the decision made once.
- **C. B now, A filed** as the follow-up that removes the mark.

Leaning **C**: it keeps this ticket's want (types read from bindings, the copies gone) and the
gate (generated code identical), and leaves the path merge to a ticket scoped for rust.

Also in this ticket, not blocked: `typeLambdaParams`' `p.typeEnc = p.declares.ty` copy goes, codegen
reading a param's type from its binding; the `decl`/`lambdaParam` reads (7 allowlist rows) moved
to the binding. Nothing done on the branch yet.
