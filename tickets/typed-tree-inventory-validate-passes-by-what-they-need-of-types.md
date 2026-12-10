---
created: 2026-12-09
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
