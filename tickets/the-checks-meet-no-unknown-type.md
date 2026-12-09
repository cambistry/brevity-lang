---
created: 2026-12-08
---
# The checks meet no unknown type

Follow-up of `no-type-is-a-compile-error-everywhere`, the part it didn't reach.
`checkAnnotationValue`, `checkAnnotationCovers`, the rebind check and `canJudgeEnc`
(src/validate.js) skip a value of unknown type. With every name and every reply typed, those
skips should go: each a check of the type, or an internal error where none is found.

Also from review of `a-destructure-s-names-take-their-reply-slots-types`:
- A destructure's item types are set after the body checks run (`destructureSlots`), so `t Text
  = x` of a destructured `x` isn't checked: type the items before the checks.
- `returnShapes` (src/return_shapes.js) writes `'Anything'` for a slot it can't type, and
  `destructureSlots`' `oneShape` refuses any `Anything` slot to tell them apart. Drop the fallback
  and that refusal together: a written `Anything` slot destructures.

A send's data reply on an instance stays typed where it's used (call_types), not marked where
it's met: rust reads a marked one wrongly (`as Item: got null`, `type_reply_decode`). So
`b Boolean = c.point()` is still refused only as it runs (`type_value_reads`).
