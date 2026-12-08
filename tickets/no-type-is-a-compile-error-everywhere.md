---
created: 2026-12-08
---
# No type is a compile error everywhere

Step 5, the last, of `investigate-every-name-is-typed`'s sequence (its Decision, 2026-12-08).

Every name has a static type; where none is found it's a compile error, so "unknown" is never a
state a pass meets, and the fallbacks go:

- js `genTyBody` (src/codegen/javascript/expressions.js): one slot of unknown type drops the
  reply's whole `ty`.
- rust `rustType` (src/codegen/rust/types.js): an unknown type is `Value`; `convertFromValue`
  gives `""`, `0.0`, `false` for a value not of the type unless `strictConvert`.
- validate: `checkAnnotationValue`, `checkAnnotationCovers`, the rebind check and `canJudgeEnc`
  skip a value of unknown type.
- erlang: not surveyed by the investigation. List its fallbacks first, before the code.

`Anything` is not "no type" (the user, 2026-12-08): it's a written type, the union of every type,
and stays, as a parent class's slot takes a child's instance. Rust's `Value` is what an
`Anything` is. A `ty` field reports a value's real type, never `Anything`.
