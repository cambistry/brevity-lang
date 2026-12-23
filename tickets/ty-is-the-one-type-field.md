---
created: 2026-12-22
depends_on: codegen-decides-nothing-inventory-and-its-check, a-bind-is-one-node-its-type-always-set, codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding, the-tree-contract-and-its-check
assigned: Chriss-Mac-mini
---
# `ty` is the one type field

notes/codegen-decides-nothing-2026-12-22.md decision 2 (typed-tree-2026-12-09.md decision 1). Depends on
`codegen-decides-nothing-inventory-and-its-check`, `a-bind-is-one-node-its-type-always-set` and
`codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding`.

Codegen reads `typeEnc`/`typeNameEnc` 829 times (js 66, erlang 71, rust 272, shared 420)
against 149 reads of `.ty`; the front end writes seven `*Enc` fields besides (`resultTypeEnc`,
`shapeEnc`, `outerTypeEnc`, `__asTypesEnc`, `attestedAsEnc`, …). A type right in `ty` and
wrong in `typeEnc` is a bug at whichever site reads the latter.

## Work

- Every read in codegen takes `ty` (a node's, a binding's), and nothing after the typer writes the
  old fields. The written type stays on its parse node for the typer alone. The front end's own
  reads are `validate-s-body-checks-read-ty`'s, `one-answer-to-what-a-call-replies`'s,
  `the-receiver-lookups-still-matching-one-type`'s and `the-front-end-types-once`'s.
- The `'Anything'` fallbacks in codegen (19) go: a missing `ty` throws as internal.
- The rust natives stay (the user, 2026-12-16), each chosen by `ty`.
- Gate: generated code identical per target where behaviour is unchanged, or each difference
  named; the check's allowlist for these reads empty.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Note from review of `a-bind-is-one-node-its-type-always-set` (2026-12-22)

- `typeEveryBind` (src/validate.js, last of the checks) copies each bind's `binding.ty` into
  `typeNameEnc`, so every bind carries the old field. It sets `ty` there, or nothing: the binding
  has it.
- `declared: true` is set for inferred types too (`typeBind`: a held actor's `b = Box()`, data
  types from `typeUntypedBinds` and `checkTypedValues`), told apart by the hidden `typeInferred`
  flag; `typeEveryBind` deletes `declared` from a declared bind left without a type. `declared`
  means a type written, and the flag goes. The held-actor case is shared with
  `a-typed-bind-of-a-held-actor-is-lowered-once`.
