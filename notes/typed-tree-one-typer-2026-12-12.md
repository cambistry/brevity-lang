# The typed tree: one typer, replacing the others — 2026-12-12

Decided with the user, 2026-12-12. Supersedes the Phases of `typed-tree-2026-12-09.md` (phases 1
and 2, and the check mode), and the phase-1 rulings of `typed-tree-pass-inventory-2026-12-10.md`
that rest on a typer running alongside today's. Its decisions 1 to 9 stand.

## The problem with phase 1

Phase 1 built the typing pass beside the front end's inferrers (`inferType`, `valueTypeOf`,
`inferExpressionTypeEnc`, `scopeTypesEnc`) and codegen's (`inferType` called on each target), and
a check mode to compare them over the suite. That is a fifth typer and an instrument, run on every
compile, read by nothing but tests: code added now against deletions later, and no row of the
report fixed meanwhile.

## Decision

1. **One typer.** `src/typing.js` computes every type: each node's and binding's `ty`, each
   function's `replyTy`, its node rules `typeByRules`. It runs on every compile because it is the
   inference, not a check of it.
2. **A node it can't type is a compile error** (decision 3 of the 2026-12-09 note), from the start.
   That is what makes "every value and slot is typed" a guarantee.
3. **Each consumer reads `ty`, its own inference deleted in the same change:** validate first
   (`valueTypeOf`, `inferExpressionTypeEnc`, `scopeTypesEnc`), then each codegen (js, erlang,
   rust), then `type_infer.js`'s `inferType`.
4. **No check mode, nothing compared at compile time.** The evidence is in the suite and in the
   work:
   - The reply-shape matrix's typing test: every shape's `replyTy` admits its written reply.
   - Generated code compared with `main`'s over every shape and program, per target. Identical
     means the deletion kept behaviour. A difference is a report row turned green, named, or a
     regression, fixed.
5. **Each step deletes more than it adds.** The end state is one typer where there were five.

## Rules settled in building it (2026-12-13)

- **A regex literal's type is `Regex`** (the user's). A Text or Blob method that takes a pattern of
  its own kind takes a Regex there too.
- **File and Dir are typed by the host's documents**, never by the compiler (the user's): plover's
  `plover/file.mjs` and `plover/dir.mjs`, which every compile of them is given. A Dir's entry is
  described in its document as the node `":[*]"` under its instance (every `:[key]`, by the
  encoding's rule for a node under a node): File's instance.
- **An `if` whose branches give different types gives their union** (`if (c) 1 else "a"` is
  `Integer | Text`), as a call on a union of classes replies their union where they differ. One with
  no `else`, where a value stands, gives its branch's type or null.
- **A bare type in a document names a type of the service's parent**
  (notes/plover-type-encoding-2026-11-21.md): the typer finds it among the classes of the documents
  the compile is given (the `document` service's `body` is HTML's). A builtin's name is never one.
- **A dependency whose document declares a class of its own name answers as that class**
  (`use document`), as validate already reads it.

## Steps

1. The typer types every node of the suite and the matrix; `untyped` becomes the "no type" error.
2. Validate reads `ty`; its scope builders and their rules deleted.
3. Codegen reads `ty`, one target at a time; `inferType` and its callers' scope building deleted.
4. Self-describing values and the one wire crossing, per target (the 2026-12-09 note's phase 3),
   and the open tickets' cases through the matrix (its phase 4), unchanged.
