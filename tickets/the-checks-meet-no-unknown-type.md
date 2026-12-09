---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-checks-meet-no-unknown-type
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
- A destructure's items are typed in the body's checks: `bindItems` (`validateBody`) puts each
  item's type (written, marked, or its slot's) into the scope the checks keep, so they judge a read
  of it as any typed name's, a value reading it (`t Text = a + 1`) and a block's read too. A lambda
  bound to a name takes the names around it that its params don't shadow (`withOuterNames`), as a
  slot's lambda did: a captured destructured name is judged in it, and a param of the same name
  shadows it. A lambda's body can't bind an enclosing name again (refused), so its params are all
  that shadow.
- `returnShapes` leaves a slot it can't type `undefined`, and `destructureSlots`' `oneShape`
  refuses that, not `Anything`: a written `Anything` slot destructures. `checkAnnotationCovers`
  still skips an untyped slot. `returnShapes` runs in the body checks, before every slot is
  typed, and there an untyped slot is unknown yet, not a missing type.
- Rust: a literal in an `Anything` slot (`r Anything = 1`) is held as a `Value`, as a union's is
  (`handleTypedAssign_Generic`); it didn't build, on `main` too.
- The send's data reply on an instance stays as the ticket says (typed where it's used).
- `types/checks_meet_types.test.js`: the reduce bind and three destructured names refused; a
  value reading one, a block's read and a lambda's capture refused; a lambda's and a slot
  lambda's (`List.map`, `reduce`) param shadowing one compiles; a written `Anything` slot
  destructured, every target.
- Filed `rust-a-map-s-braced-function-ending-in-return-doesn-t-build` (Exterminate): the review's
  `List.map(…, (a Text) -> { t Text = a; return t })` doesn't build on rust, on `main` too; the
  test's map function ends in `t`.

## Sent back from review (2026-12-09)

The work stays on `t/the-checks-meet-no-unknown-type` (origin): resume there.

**A regression.** `checkDestructuredReads` keeps its own map of destructured names, and a lambda's
param never takes a name out of it: a param that shadows a destructured name is read as the
destructured one. Compiled on js, erlang and rust, the branch beside `main`, the same on each:

```brevity
pair = () -> { return 1, "x" }
@go = {
  a, b = pair()
  f = (a Text) -> {
    t Text = a
    return t
  }
  return f("y")
}
```

| Probe | `main` | branch | |
|---|---|---|---|
| `f = (a Text) -> { t Text = a … }` after `a, b = pair()` (above) | compiles | refused: "Cannot bind 't Text' to 'a', which is Integer" | regression |
| `List.map(["p"], (a Text) -> { t Text = a; return t })` after `a, b = pair()` | compiles (js, erlang) | refused, the same | regression |
| `g = () -> { t Text = a … }`, `a` captured from `a, b = pair()` | compiles | refused | right: newly caught |
| `t Text = a + 1` after `a, b = pair()` | compiles | compiles | gap left: only a bare name is checked |
| `n Integer = a; t Text = b`, and the same of `bx.pair()` | compiles | compiles | right |
| `n Integer = List.size(xs)`, `m Integer \| null = List.at(xs, 0)`, `k Integer = own() + 1` | compiles | compiles | right |
| `@other = (a Text) -> { t Text = a }` beside a handler destructuring `a` | compiles | compiles | right |

The ticket asked to type a destructure's items before the checks, so the checks see them through
the scope they already keep. A second scope walk that checks only a bare name is duplicate scope
logic (work.md, "Self-review" 3), and it misses shadowing and expressions.

Before readying again:
1. Type a destructure's items before the body checks, as the ticket asks, so the ordinary checks
   judge them through the scope they keep; drop `checkDestructuredReads`. If it has to stay, a
   lambda's params (and any name a nested scope binds) shadow a destructured name.
2. Compile tests: both lambda-param shadows above compile; a captured `a` bound `Text` in a
   lambda, and `t Text = a + 1`, are refused.
3. Self-review: every other place that binds a name (a block's local, a nested lambda's own
   destructure, a `reduce`'s and a `List.map`'s function params).

Answered (2026-12-09): `checkDestructuredReads` is gone; the items are typed in the body's checks
(1). The tests (2) are in `checks_meet_types.test.js`. Self-review (3): a block's local, a nested
lambda's own destructure and a rebind in a lambda are refused as rebinds of an enclosing name;
`reduce`'s and `List.map`'s params shadow.
