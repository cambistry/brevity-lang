---
created: 2026-12-15
depends_on: a-bind-is-one-node-its-type-always-set, the-tree-contract-and-its-check
assigned: Chriss-Mac-mini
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
