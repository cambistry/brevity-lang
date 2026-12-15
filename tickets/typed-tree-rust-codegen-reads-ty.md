---
created: 2026-12-09
---

**Folded into `typed-tree-codegen-reads-only-ty`** (the user, 2026-12-15), with the other two
targets' tickets: `typed-tree-bindings-and-one-typing-pass` made every codegen read `ty`.
# Typed tree: rust codegen reads ty

Phase 2 of `notes/typed-tree-2026-12-09.md` (decision 6). Waits on phase 1
(`typed-tree-bindings-and-one-typing-pass`, `typed-tree-check-mode-compares-inference-with-ty`).

Want: src/codegen/rust reads each expression's and binding's `ty`, and never infers: its
`inferType` calls and its receiver lookups by form (`heldInstance`, `instanceReceiverClass`,
`isStateChildCall`, `selfSpawnedRefs`, `instanceLocals`) go, and its fallbacks with them (an
unknown type as `Value`, a conversion to a type's default). A missing `ty` throws, as a compiler
bug. The check mode's entries for rust are each settled.

The reply-shape matrix's report (`the-reply-shape-matrix-builds-through-each-target-s-compiler`)
is read before and after: no row worse, the rows turned green named in the Done section.
