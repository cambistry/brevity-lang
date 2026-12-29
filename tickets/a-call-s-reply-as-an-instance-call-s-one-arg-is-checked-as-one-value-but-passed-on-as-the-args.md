---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args
---
# Fix: A call's reply as an instance call's one arg is checked as one value, but passed on as the args

Found working `an-instance-call-s-named-arg-to-an-anything-param-loses-what-it-is` (2026-12-19), on
`main` (bc61bdc3).

Problem:

```brevity
Box2 = *{
  n *Anything = 0
  @keep! = (x Anything) -> { n <- x }
  @keepN! = (x: Anything) -> { n <- x }
  @get = { return n }
}
mk = () -> (a: 1, b: "x")
mx = () -> (x: 5)
@forwarded = {
  b = Box2()
  b.keep!(mk())
  return b.get()
}
@fits = {
  b = Box2()
  b.keepN!(mx())
  return b.get()
}
```

- The arg check counts `mk()` as one positional: `forwarded` compiles (one positional for `x`), and
  `fits` is refused ("'Box2.keepN!()' call doesn't match any signature: (x: Anything). Got 1
  positional").
- js and erlang pass the reply on as the call's args (right), which the check didn't see:
  `forwarded` gives `keep!` `a:` and `b:`, no `x`, and replies `ex: "'a': the destructure got 0
  values for 1"`.
- Rust holds the call as one value (wrong): `forwarded` replies `{ a: 1, b: 'x' }`.

Expect: a reply is a tuple as a call's args are (notes/every-name-is-typed-2026-12-08.md): a call
standing as the one arg passes its tuple on.

## Expect

- The check reads a call's reply alone in the parens as the args it is: `fits` compiles and
  replies `5`; `forwarded` is refused at compile time (`keep!` takes `x`, given `a:` and `b:`).
- Rust passes it on as js and erlang do. Runtime tests, every target.

## Done

A call alone in another call's parens passes its reply on as the args.

- **Check** (`src/validate.js` `extractCallArgs`): a sole call arg whose reply is several values,
  or named, is read as those args, each typed by its slot. This covers every call the arg check
  reads: own functions, constructors and instance functions.
- **Lowering** (`src/as_check.js` `forwardCallReplies`, run first in `lowerStatement`): the
  reply is taken apart first (`a1, b: a2 = m2()`), and its values become the call's args, as slots
  for a dot call and as values plus a bag for a function call. A lambda whose value forwards
  (`() -> g(m2())`) becomes one that returns it, so the reply is taken apart in its body.
- Test: `functions/reply_as_args.test.js`, on js, erlang, rust and browser. It covers each runtime
  shape below and both refusals.

### Probed

Run on js, erlang and rust; `main` is the same on all three.

| shape | `main` | branch |
|---|---|---|
| `k.keep!(one())`, `keep! = (x: Anything)`, `one = () -> (x: 5)` (the ticket's `fits`) | refused: `Got 1 positional` | `5` |
| `k.two!(mixed())`, `two! = (a Integer, b: Text)`, `mixed = () -> (7, b: "y")` | refused | `"y"` |
| `k.two!(j.pair())`, another actor's reply | refused | `"z"` |
| `k.two!(mixed())` in a class's function | refused | `"y"` |
| `return g(mixed())`, an own function | refused: `'g()' … Got 1 positional` | `"y"` |
| `g(mixed())` as the handler's whole value | refused | `"y"` |
| `R(mixed())`, a constructor | refused: `'R()' … Got 1 positional` | `"y"` |
| `v Text = g(mixed())` | refused | `"y"` |
| `if k > 0 { return g(mixed()) }` | refused | `"y"` |
| `f = () -> g(mixed())`, and `{ return g(mixed()) }` | refused | `"y"` |
| `b.keep!(named())`, `keep! = (x Anything)` (the ticket's `forwarded`) | compiles | refused: `Got 0 positional, named: a, b` |
| `g(pair())`, `g = (x Integer)`, `pair = () -> (1, 2)` | compiles | refused: `Got 2 positional` |

Not probed: a forwarded reply into a remote service's call over opre. A sole arg of one value is
unchanged; the js project is green.

## Sent back from review (2026-12-20)

Decided with the user: a forwarded reply's named field with no receiver is dropped, not
refused (notes/tuple-is-the-supertype-of-terms-2026-12-19.md). `g` is arity 1, and `two()`'s
reply destructures as one positional.

```brevity
g = (x Integer) -> x
two = () -> (1, k: 2)
@go = { g(two()) }
```

| | main js / erlang / rust | branch |
|---|---|---|
| `g(two())` | ex / 1 / 1 | refused, "Got 1 positional, named: k", all |
| `List.map([1], (i Integer) -> g(mixed()))` | refused | js, erlang "y"; rust `ex: "as Integer: got null"` |

The rust failure is an older bug: `List.map([1], (i Integer) -> { x, b: y = mixed(); return x })`
replies the same ex on rust on main (js 7). Filed:
`rust-a-destructure-in-a-list-function-s-lambda-replies-null` (To Do).

1. Expect: `g(two())` replies `1` on every target; a runtime test.
2. Keep `forwarded`'s refusal (all named, no positional for `x`): that's a count, not a dropped field.
3. The `List.map` forwarding shape in the test, once the filed rust bug is fixed (or fix it here).

### Answered (2026-12-22)

1. **`g(two())` replies `1` on every target.** A named value the callee takes no param for is
   dropped, in the check (`src/validate.js` `extractCallArgs` marks a forwarded reply's names;
   `clauseAccepts` lets one no param takes pass) and in the lowering (`src/as_check.js`
   `takenNames`: an own function's named params, or an instance's of a class here by the
   receiver's type; a named rest takes every name). Runtime test, `@dropped` and
   `@droppedOnInstance`, in `functions/reply_as_args.test.js`.
2. **`forwarded`'s refusal is kept:** all named, no positional for `x`, still "Got 0
   positional, named: a, b" (the compile test stands).
3. **The `List.map` shape is in the test** (`@inMap`, `["y"]`): its rust bug
   (`rust-a-destructure-in-a-list-function-s-lambda-replies-null`) is landed.

Green on js, erlang, rust and browser (20); the js project green (10009). One commit.

#### Probed (2026-12-22)

Run on js, erlang and rust (a scratch test; `main` af01473c2 in a scratch worktree).
`h = (x Integer) -> x`, `two = () -> (1, k: 2)`, `Box.keepOne! = (x Integer)`, `R = (x Integer) -> *{…}`.

| shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `h(two())`, the handler's whole value | ex / 1 / 1 | 1 |
| `return h(two())` | ex / 1 / 1 | 1 |
| `v Integer = h(two())` | ex / 1 / 1 | 1 |
| `if k > 0 { return h(two()) }` | ex / 1 / 1 | 1 |
| `f = () -> h(two())` | ex / 1 / 1 | 1 |
| in a class's function | 1 / ex / 1 | 1 |
| `b.keepOne!(two())`, an instance | 1 / 1 / ex | 1 |
| `b.keepOne!(j.pair())`, another actor's reply | 1 / 1 / ex | 1 |
| `R(two())`, a constructor | 1 / `[1, { k: 2 }]` / 1 | 1 |
| `List.map([1], (i Integer) -> h(two()))` | ex / `[1]` / `[1]` | `[1]` |

Not probed: a forwarded reply into a remote service's call over opre (its params aren't known
here, so its named values are sent on): filed, `a-forwarded-reply-s-named-value-into-a-remote-service-s-call-isn-t-dropped` (To Do).

## Sent back from review (2026-12-22)

Every runtime shape is right and the same on js, erlang and rust (`h(two())` 1, `add(pair())` 7,
`both(two())` 12, through a function param 7, in a Text interpolation `"7"`, the forwarded call
run once). Each 2026-12-20 point is met. One regression:

```brevity
add = (a Integer, b Integer) -> a + b
tx = () -> ("a", 2)
@go = { return add(tx()) }
```

| | main | branch |
|---|---|---|
| `add(tx())` | refused (by its count, "Got 1 positional"): right | compiles; `ex: error` at run time, every target: wrong |

A forwarded value's type is never checked. `extractCallArgs` makes each part
`{ type: 'AsExpr', expr: soleCall, typeNameEnc: e.typeEnc }`; `argTypeOf` doesn't type it, and
`checkClauseTypes` skips it (`if (argType === undefined) continue;`). A silent acceptance, and a
slot judged without its type (memory/compiler.md, notes/every-name-is-typed-2026-12-08.md).

Structure (the retrospective of 2026-12-22: one rule, decided once, from the typed tree): the
check reads the reply's parts from `callReturns(…).shapes`, the lowering from
`arg.ty ?? inferType(…)`; "a named value no param takes is dropped" is written twice
(`call.forwarded` in the check, `takenNames` in the lowering).

Before readying again:
1. Each forwarded part is checked against its param by its own type (`e.typeEnc`, the slot's):
   `add(tx())` refused, positional and named (`both(k: …)` given a Text), a compile-error test of each.
2. The check and the lowering take the reply's parts from one source, the typed tree's `ty`: no
   `callReturns(…).shapes` or `inferType` for this rule. Which names a callee takes, read once.

## Closed (2026-12-29)

Merged into `a-call-s-args-are-checked-in-only-some-places`. Its branch `t/a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args` is kept until
that ticket lands: don't delete it.
