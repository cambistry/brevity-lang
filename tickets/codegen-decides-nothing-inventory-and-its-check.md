---
created: 2026-12-22
blocked: design
---
# Codegen decides nothing: the inventory, and the check that holds it

The restructure's first step (notes/codegen-decides-nothing-2026-12-22.md). Every place after the typer that decides meaning instead of
reading it: a type inferred or defaulted, a wire tag chosen, an address resolved to an arm or an
actor, a capture set placed, a `typeEnc`-family field read.

## Work

- **The inventory**, in the note's "Where": each place by file and function, the rule it decides,
  and the lowered-tree field or node that will carry it. Group by rule, not by target: one rule
  decided in three codegens is one row with three places.
- **The check:** a test (beside `__tests__/codegen/`, js project) that fails when a codegen file
  reads a type field other than `ty`, falls back to `'Anything'`, or calls a front-end typer,
  with an allowlist of today's places, each naming the ticket that removes it. A new place fails it.
- **The split:** the inventory checked against the queued tickets
  (`ty-is-the-one-type-field`, `the-front-end-types-once`,
  `the-lowered-tree-carries-each-slot-s-wire-tag`,
  `the-lowered-tree-names-each-function-value-s-arm`, `a-closure-construction-is-one-node`):
  each place is in one, and a rule none covers gets a ticket of its own, filed in Queued.
- The node shapes for an arm and a closure construction proposed in the note, for the user.

No generated code changes.

## Blocked

2026-12-22: its note, `notes/codegen-decides-nothing-2026-12-22.md`, is on no ref: not on `main`,
origin or any branch, and not in the main checkout. The inventory's places ("Where") and the
proposed node shapes are the note's, and this is central design (no defaults): it waits for the
note to be pushed to `main`. Nothing done; no branch.
