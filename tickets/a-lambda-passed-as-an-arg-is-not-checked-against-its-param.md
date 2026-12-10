---
created: 2026-12-09
---
# A lambda passed as an arg isn't checked against its param

Found working `the-reply-shape-matrix-builds-through-each-target-s-compiler` (2026-12-09).

```brevity
@g = (f () -> (Integer)) -> { return f() }
@r = { return @g((x Integer) -> { return 1 }) }
```

compiles on `main`: a lambda of one param where one of none is wanted. A call's arg check
(`checkClauseTypes`, src/validate.js) types an arg by `inferExpressionTypeEnc`, which gives a
`Function` node no type, so the check skips it. (Unbraced, `() -> 1` was typed as its body's value,
`Integer`, and refused for the wrong reason; that ticket's branch reads the arg as the lambda it is,
so both forms are skipped alike.) Want: a lambda written as an arg is typed as the function it is
(its params', and its reply's where known) and checked like any arg.
