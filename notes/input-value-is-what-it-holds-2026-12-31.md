# An input's value is what it holds — 2026-12-31

## Decision

- **`input.value()` and `input.checked()` read the input's state now:** what's been typed or
  ticked, the DOM's `value` and `checked` properties, not its attributes, which hold only the
  values it started with. Every other accessor reads its attribute. A page reads what
  a user typed as `typed Text | null = box.value()`, in the box's `oninput`.
- Runtime: the input's entries in `TAG_ACCESSORS` (src/codegen/browser/runtime.js) are `live
  text` and `live boolean`.

## Open

- `textarea` and `select` hold a value that's typed or chosen too; neither has a `value`
  accessor yet.
