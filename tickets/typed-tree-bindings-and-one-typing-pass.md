---
created: 2026-12-09
---
# Typed tree: bindings and one typing pass

Phase 1 of `notes/typed-tree-2026-12-09.md` (decisions 1 to 3). Waits on
`typed-tree-inventory-validate-passes-by-what-they-need-of-types`; re-scope from its findings
before starting.

Want:
- A name refers to its binding (a param, a local, a cell, a capture), the binding holding the
  name's `ty`. A capture is a reference to the outer binding.
- One pass gives every expression and every binding its `ty`, an Opre type encoding
  (src/type_enc.js): binds, flow narrowing (after a null guard, in an `if`'s branches), receivers'
  classes (`receiverClassesBy`), call replies (declared, or to a fixed point over the file's
  functions), a lambda's params from where it's passed. A node it can't type is the one "no type"
  compile error.
- It runs alongside today's passes: nothing reads `ty` yet but the check mode
  (`typed-tree-check-mode-compares-inference-with-ty`).

Tests: the typing pass's `ty` for each shape of the reply-shape matrix's reads, in each place.

The reply-shape matrix's report (`the-reply-shape-matrix-builds-through-each-target-s-compiler`)
is read before and after: no row worse, the rows turned green named in the Done section.

## Decision (2026-12-09, the user's): re-scope and go on

In a self-supervised run, the re-scope is written into this ticket and the work starts at once; the
user reviews the scope with the work in Review.
