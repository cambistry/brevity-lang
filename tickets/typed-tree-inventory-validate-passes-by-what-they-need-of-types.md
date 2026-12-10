---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/typed-tree-inventory-validate-passes-by-what-they-need-of-types
---
# Typed tree: inventory validate's passes by what they need of types

Phase 1 of `notes/typed-tree-2026-12-09.md` (decision 4): the pipeline is ordered parse, resolve
names, lower what needs no type, type, check, lower what needs types, generate.

`validateProgram` (src/validate.js) runs about a hundred passes, lowering, checking and typing
interleaved; the `mark*` and `infer*` passes run two or three times. Also `compileAst`'s
(src/compile_ast.js) and `extract`'s.

Want: a table of every pass: what it reads of types, what types it writes (which node fields),
what it lowers, and so which bucket it falls in; the passes that would fold into the typing pass;
each node type field (`typeEnc`, `typeNameEnc`, `resultTypeEnc`, `fieldTypeEnc`, `valueTypeEnc`,
`outerTypeEnc`, …) and who writes and reads it. The findings go in the note (or a dated note
beside it); the next Phase 1 tickets are re-scoped from them.

An investigation: no code changes.

## Done

`notes/typed-tree-pass-inventory-2026-12-10.md`, pointed to from `typed-tree-2026-12-09.md`'s Open:
- Every pass run, 114, from `extract` through `compileAst` and `validateProgram`: what it reads and
  writes of types, what it lowers or checks, its bucket (resolve 20, lower-untyped 26, type 13,
  check 27, lower-typed 9, mixed 19), and why the repeated ones repeat.
- Each type field (`typeEnc`, `typeNameEnc`, `resultTypeEnc`, `fieldTypeEnc`, `valueTypeEnc`,
  `outerTypeEnc`, and 15 more): its writers, front-end readers, codegen readers per target.
- The passes the typing pass folds in, and the order constraints among them.
- Twelve ordering hazards with file:line, among them: most type-reading checks run before the
  types exist and pass an unknown one; reply types for the wire and the service document come from
  an untyped tree; lowerings after typing change the tree; inferred types are written as declared.
- "For phase 1", at its head, re-scopes the next tickets: the typing pass first runs at the end of
  `validate`, on codegen's tree; a binding's `ty` keeps declared apart from inferred; the check mode
  compares at the end of validate and in codegen.

Two citations spot-checked wrong by a line or more were corrected; parts of `validateBody`
(vp:5778-5877, :5958-5985) and how far `inferCallBinds`' infer mode reaches are marked unsettled.

### Probed

No code changed: notes only. Nothing to compile or run; no shapes probed.
