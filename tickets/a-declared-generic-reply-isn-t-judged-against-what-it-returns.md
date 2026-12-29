---
created: 2026-12-26
---
# Fix: A declared generic reply isn't judged against what it returns

Found working `map-type-package`; on main too.

Problem: `@go = (xs List[Integer]) : List[Text] -> xs` compiles. A scalar is judged, rightly: `@go =
(n Integer) : Text -> n` is refused with `'@go' declares 'Text', and a path returns Integer`. The
check (`checkDeclaredReturns`, src/validate.js) judges only what `canJudgeEnc` takes, and a generic
(`List[…]`, `Map[…]`) isn't among them.

Expect: a declared `List[T]` or `Map[K, V]` reply is judged as a bind of that type is
(src/assignable.js), with a front test of each.

## Closed (2026-12-29)

Merged into `a-value-that-doesn-t-fit-its-written-type-compiles`.
