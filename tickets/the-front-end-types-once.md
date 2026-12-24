---
created: 2026-12-22
---
# The front end types once

notes/codegen-decides-nothing-2026-12-22.md decision 3. Beside `validate-s-body-checks-read-ty`, `one-answer-to-what-a-call-replies`
and `the-receiver-lookups-still-matching-one-type` (validate's share), this is the rest of the
front end: `as_check.js` (14 `inferType`/`inferExpressionTypeEnc` calls), `call_types.js`,
and the parser's guessing passes (`settleSortFunctions`, whose scope map guesses which names are
functions before the typer runs; `list-sort-given-a-name-that-isn-t-a-function-compiles` was
sent back for growing it).

## Work

- Each pass that needs a type runs after the typer and reads `ty`; one that runs before it and
  needs a type moves after it (sort's key-or-comparator settled from the name's `ty`).
- `inferExpressionTypeEnc` and `inferType` called by nothing outside the typer; then deleted, or
  folded into it.
- Each check's message kept; a compile test for each refusal that moves.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Decisions

2026-12-23, defaults taken in working it:

1. **Its share:** `as_check.js`, `type_value_reads.js`, and the parser's two guessing passes
   (`settleSortFunctions`, `settleIndexedRefs`). validate's own calls are its siblings'
   (`validate-s-body-checks-read-ty`, landed, `one-answer-to-what-a-call-replies`,
   `the-receiver-lookups-still-matching-one-type`); `return_shapes.js` and `call_types.js` are
   what a call replies (`one-answer-to-what-a-call-replies`) and receivers' classes
   (`the-receiver-lookups-still-matching-one-type`).
2. **A file's header stays typed in extract,** before the typer: a param's type from its default,
   a type namespace's values, the parser's guess at an untyped cell. The interface is written from
   extract's result, so these can't follow the typer without deciding when it's written. Filed:
   `a-file-s-header-is-typed-before-the-typer-runs` (top of To Do).
3. **`List.sort`, `over` and `reduce` given a function by name are settled by the typer,** from the
   name's `ty`: key or comparator, and whether it takes the element's index (wrapped in a lambda
   that passes it on, its names bound). This covers what `list-sort-given-a-name-that-isn-t-a-function-compiles`
   asks for once sent back (key or comparator from the typed tree; the parser's scope deleted;
   `h = mk()`, an `if` and a lambda's untyped param sort), with its refusals for a non-function,
   `Anything` and `Function`.
