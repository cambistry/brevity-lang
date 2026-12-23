---
created: 2026-12-15
assigned: Chriss-Mac-mini
depends_on: tuple-is-no-type, no-tuple-in-the-typer-codegen-runtimes-or-wire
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

## Decisions

2026-12-23, with the user.

1. **C: the front end's mark stays, renamed and contracted; the one-path merge is its own ticket**
   (`every-bind-takes-one-path`, the bottom of Queued). `typeInferred` becomes a contract field on
   `Assign` named for what it is: a representation hint, "this value is decoded as its type"
   (rust converts a `Value` to the native type, `convertFromValue`), set by the front end on the
   binds it sets today. Codegen reads every bind's and param's type from its binding (`bindTy`,
   `declares.ty`), never `typeNameEnc` for a bind; the paths stay two per target, chosen once,
   by the mark. Generated code identical per target.
2. **It waits on the tuple work:** `tuple-is-no-type` (the source: a bind takes one value, `...t =
   v` holds a tuple) and `no-tuple-in-the-typer-codegen-runtimes-or-wire` (`'Tuple'` out of the
   compiler). After them a bind never holds a tuple: the "tuple written out" case leaves the mark,
   the bind paths' `typeNameEnc === 'Tuple'` branches are gone, and the scratch attempt's
   whole-or-one read (`bindTy(s) === 'Tuple'`) isn't needed.

Also in this ticket: `typeLambdaParams`' `p.typeEnc = p.declares.ty` copy goes, codegen reading a
param's type from its binding; the `decl`/`lambdaParam` reads (7 allowlist rows) moved to the
binding.

Scratch findings from the first attempt (codegen's `typedBind` keyed on `declared` alone): js 1
failure (`bind_value`, a branch's last untyped bind gave null: every bind sets the branch's
value), erlang 1 (`rest_param_whole`, an own call's bind read by its binding's type), rust 340 in
16 files, mostly `E0308` (the untyped path binds a `Value` where the typed binds the native
type): the reason for C. Nothing on a branch yet.
