---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lambda-passed-as-an-arg-is-not-checked-against-its-param
---
# Fix: a lambda passed as an arg isn't checked against its param

Found working `the-reply-shape-matrix-builds-through-each-target-s-compiler` (2026-12-09).

Problem:

```brevity
@g = (f () -> (Integer)) -> { return f() }
@r = { return @g((x Integer) -> { return 1 }) }
```

compiles on `main`: a lambda of one param where one of none is wanted. A call's arg check
(`checkClauseTypes`, src/validate.js) types an arg by `inferExpressionTypeEnc`, which gives a
`Function` node no type, so the check skips it. (Unbraced, `() -> 1` was typed as its body's value,
`Integer`, and refused for the wrong reason; that ticket's branch reads the arg as the lambda it is,
so both forms are skipped alike.)

Expect: a lambda written as an arg is typed as the function it is (its params', and its reply's
where known) and checked like any arg; the call above is refused.

## Done

A call's arg check (`checkClauseTypes`, src/validate.js) types a lambda by its typed-tree type
(the typing pass's `ty`: its params' types, hinted from the slot where untyped, and its reply), and
judges it with `assignable` against the param's profile. Two rules match what the compiler already
does:

- **By position.** The slot's param names are set aside (`(s: Signal) => .` takes `(s) -> …`), as
  the typing pass hints a lambda's params by index. Whether that's right is filed:
  `a-lambda-s-positional-param-for-a-named-slot-of-a-function-type` (To Do).
- **A writing slot's reply** (`=>`) stays src/effects.js `settleWritingSlot`'s, which knows
  falling off the end gives self; here, only its params.

Tests: `__tests__/functions/higher_order.test.js`, "a lambda arg is checked against its param".

The message shows a lambda written `->` as `~>`: a lambda's type makes no writes claim, the open
question of `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param`.

### Probed

Each a compile on `main` (a87d98fb) and the branch, js / erlang / rust (validation is shared: the
three agree in every row).

| Shape | `main` | branch |
|---|---|---|
| the ticket's: one param where none is wanted, braced, to a handler | compiles | refused |
| none where one is wanted, unbraced, in a file-level bind | compiles | refused |
| a reply of another type, as a named arg | compiles | refused |
| to an instance's function (`b.run(…)`) | compiles | refused |
| to a term's field (`Holder(fn: …)`) | compiles | refused |
| a param of another type | refused (`passes 'a' an Integer, which isn't a Text`) | same |
| untyped param `(x) -> x + 1`, and a braced `return` | compiles | compiles |
| `=>` slots (`__tests__/functions/bang.test.js`): reply judged by effects.js | its messages | same |
| to a local function (`apply` bound in the handler) | compiles | compiles: filed |
| in an unbraced lambda's body (`g = () -> apply(5, (a Text) -> 1)`) | compiles | compiles: filed |

The last two aren't lambda-specific: neither call is arg-checked at all, a Text for an Integer
included. Filed: `a-local-function-s-call-and-an-unbraced-lambda-s-call-aren-t-checked-against-their-params`
(To Do). Not probed: a lambda to another actor's function (its own open ticket,
`a-lambda-passed-to-another-actor-is-refused-by-a-reading-param`). Only compile-time behaviour
changes, so nothing was run.

## Sent back from review (2026-12-19)

**Regression: a lambda with a defaulted or a rest param, passed to a slot it can serve, is
refused.**

```brevity
@g = (f () -> (Integer)) -> { return f() }
@r = { return @g((x Integer = 1) -> x) }
@g2 = (f (Integer) -> (Integer)) -> { return f(2) }
@r2 = { return @g2((...xs) -> 1) }
```

Expect: `1` for both, as on `main`. The branch's refusal is the problem:

| | `main` | branch |
|---|---|---|
| `r`, js / erlang | `1` | refused: "'(Integer) ~> (Integer)' is not assignable to '() -> (Integer)'" |
| `r2`, js / erlang | `1` | refused: "'(Tuple) ~> (Integer)' is not assignable …" |

The lambda's type drops its optional group: notes/optional-params-2026-12-04.md writes it
`([Integer]) -> (Integer)`; a rest shows as `(Tuple)`. `&h` of such a function is refused on
`main` already.

### Before readying again

1. A lambda's optional params kept bracketed in its type, and a rest taking any args past the
   params before it, so `assignable` takes `(x Integer = 1) -> x` for `() -> (Integer)` and
   `(...xs) -> 1` for `(Integer) -> (Integer)`.
2. Both shapes in the tests: compiled, and a runtime reply on every target.
3. The `&h` forms fixed the same way, or filed and named.

## Closed (2026-12-29)

Merged into `a-call-s-args-are-checked-in-only-some-places`. Its branch `t/a-lambda-passed-as-an-arg-is-not-checked-against-its-param` is kept until
that ticket lands: don't delete it.
