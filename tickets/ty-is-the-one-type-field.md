---
created: 2026-12-22
assigned: Chriss-Mac-mini
---
# `ty` is the one type field

notes/codegen-decides-nothing-2026-12-22.md decision 2 (typed-tree-2026-12-09.md decision 1). Depends on
`codegen-decides-nothing-inventory-and-its-check`, `a-bind-is-one-node-its-type-always-set` and
`codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding`.

Codegen reads a type field besides `ty` 568 times, in 206 functions (`typeNameEnc` 336, `typeEnc`
175, the rest `targetTypeEnc`, `outerTypeEnc`, `paramTypeEnc`, …; rust 374, erlang 93, js 80, shared
21), and through a front-end function that reads one 107 times (`rustNameTy` 86): the inventory's
allowlist, `__tests__/codegen/decides_nothing_allowlist.json`. The front end writes seven `*Enc` fields besides (`resultTypeEnc`,
`shapeEnc`, `outerTypeEnc`, `__asTypesEnc`, `attestedAsEnc`, …). A type right in `ty` and
wrong in `typeEnc` is a bug at whichever site reads the latter.

## Work

- Every read in codegen takes `ty` (a node's, a binding's), and nothing after the typer writes the
  old fields. The written type stays on its parse node for the typer alone. The front end's own
  reads are `validate-s-body-checks-read-ty`'s, `one-answer-to-what-a-call-replies`'s,
  `the-receiver-lookups-still-matching-one-type`'s and `the-front-end-types-once`'s.
- The `'Anything'` codegen gives as a type (33, wherever it stands: a fallback, an argument, a written `typeNameEnc: 'Anything'`) goes: a missing `ty` throws as internal.
- The front-end functions codegen calls read `ty` too (`rustNameTy`, `replyTy`, `outer_reads`'s, `subclass`'s through `super_calls` and `service_doc`), or codegen reads `ty` in their place.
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

## Decisions

2026-12-23, defaults taken in starting it (a census of the corpus the js project compiles: each
node kind's type fields against its `ty`).

1. **Every node codegen reads a type of carries `ty`**, set once the checks have run (validate's
   last pass, where `typeEveryBind` stands): a bind by its binding (`bindTy`, as now); a slot (a
   param, a destructured item, a class's param, a type's field) its binding's where it has one,
   else the type written for it; a cell's declaration (`RefDecl`, `StateVarDecl`, `BareTypeDecl`)
   its binding's; a reply, a cell's notify, an outer write, an `as` clause the type they carry.
   Codegen reads `ty` alone.
2. **A lambda's param written `Actor`, given an instance of a class where the lambda is passed,
   is typed as that class** (the typer's `paramTy`, as its binding is): codegen follows it. A
   lambda is passed in one place, so the narrowing is exact. Each generated difference is named
   in Done.
3. **An `as` attested on a value (`attestedAsEnc`)** is a type other than the value's own: it
   becomes the value's `AsExpr`, whose `ty` is the attested type, as an `as` written in place is.
4. **A function's written reply type (`returnTypeEnc`)** is read off its `ty`, the function's
   profile.
