---
created: 2026-12-22
depends_on: codegen-decides-nothing-inventory-and-its-check, validate-s-body-checks-read-ty
assigned: Chriss-Mac-mini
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
