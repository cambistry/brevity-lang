---
created: 2026-12-09
---
# Typed tree: check mode compares inference with ty

Phase 1 of `notes/typed-tree-2026-12-09.md`. Waits on `typed-tree-bindings-and-one-typing-pass`.

Want: a mode (an env var) in which every existing inference, the front end's (`inferType`,
`valueTypeOf`, `inferExpressionTypeEnc`, `scopeTypesEnc`, `resolveObjType`) and each codegen's
`inferType` calls, compares its answer with the node's `ty` and logs each difference: where, what
each said, the source line. Run over the whole suite and the board; the log, grouped by cause, goes
in the note. It measures the gap before phase 2, and each entry is a bug in one or the other.
