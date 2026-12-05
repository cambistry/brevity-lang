# A param's or field's type from its default — 2026-12-04

Decided with the user (ticket `type-inference-from-defaults`). Extends
`param-default-expressions-2026-11-10.md`, where only a literal default typed an untyped param;
read with `values-in-params-2026-12-04.md` and `optional-params-2026-12-04.md`.

## Decision

- **Spelling:** `(x = 1)` positional, `(state: = "complete")` named: each takes its type from its
  default. `state: "complete"` is a matched value, never a default.
- **Any default gives its type when it can be inferred,** as an untyped bind takes its value's:
  `(a Integer, b = a + 1)` makes `b` an Integer, from the actor's cells and the list's other
  params, one typed so before another that names it. A public function's param may be typed so.
  It is an error only when the type can't be inferred ("its default's type can't be inferred").
- **A type's named field takes its type from its default:** `type Prefs(size: = 12)`. A field's
  default is a literal, so `null` gives no type (an error). A positional field keeps its type
  written.

## Where

The parser marks an untyped param whose default isn't a literal; `typeParamsFromDefaults`
(`src/param_defaults.js`) types it, at the start of extract (so the service document has it) and
of validation.
