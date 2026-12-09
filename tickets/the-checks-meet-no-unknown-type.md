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

## Done

- `canJudgeEnc`, the rebind check (`bindName` in `validateBody`) and `checkAnnotationValue` take an
  unknown type as an internal error. Probed first: none of them meets one across the suite on
  `no-type`'s branch.
- `valueType` (the bind check's value) types a value that mentions a call, and a name missing from
  the scope's types, by `inferType`; it returned null for both, so `t Text = reduce 0, xs, …` went
  unchecked.
- A destructure's items are typed in `refuseUntypedBinds`, after the body's checks:
  `checkDestructuredReads` then judges each typed bind of a destructured name, as any bind of a
  typed name is.
- `returnShapes` leaves a slot it can't type `undefined`, and `destructureSlots`' `oneShape`
  refuses that, not `Anything`: a written `Anything` slot destructures. `checkAnnotationCovers`
  still skips an untyped slot. `returnShapes` runs in the body checks, before every slot is
  typed, and there an untyped slot is unknown yet, not a missing type.
- Rust: a literal in an `Anything` slot (`r Anything = 1`) is held as a `Value`, as a union's is
  (`handleTypedAssign_Generic`); it didn't build, on `main` too.
- The send's data reply on an instance stays as the ticket says (typed where it's used).
- `types/checks_meet_types.test.js`: the reduce bind and three destructured names refused; a
  written `Anything` slot destructured, every target.

## Blocked (2026-12-09)

Waits on `no-type-is-a-compile-error-everywhere` landing (in Review): a clear base dependency. The
work assumes every name and reply typed, which `no-type` makes so. The branch
`t/the-checks-meet-no-unknown-type` was made from `no-type`'s (`5d3a4afc`). Its one commit is
`The checks meet no unknown type`, and the full suite is green on it (2026-12-09). Once `no-type`
lands: `git rebase --onto main 5d3a4afc` in the worktree, then `review.mjs` with the full suite.
