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

## Blocked (2026-12-10): on `typed-tree-bindings-and-one-typing-pass`

The `ty` it compares against comes from that ticket's typing pass, parked (itself waiting on
`the-reply-shape-matrix-builds-through-each-target-s-compiler`). Nothing done here yet.

Next, once it lands: the mode (`BV_TYPE_CHECK=<log file>`) wraps `inferType`, `valueTypeOf`,
`inferExpressionTypeEnc`, `scopeTypesEnc`, `resolveObjType` and each codegen's `inferType` calls,
comparing each answer with the node's `ty` (static: the binding's type admits the value's, as in
the typing pass's matrix check) and logging differences with file, line and both answers; and the
pass's `ast.untyped`. Run over the suite and the board, group by cause, write the log's summary in
the note (notes/typed-tree-pass-inventory-2026-12-10.md's "For phase 1" names where to compare: the
end of validate and codegen). Known differences to expect: a List literal's type (first element
against the types held), an inferred bind (`typeInferred`).
