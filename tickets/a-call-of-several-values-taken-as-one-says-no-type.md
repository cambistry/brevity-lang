---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-of-several-values-taken-as-one-says-no-type
---
# A call of several values taken as one says "no type"

Follow-up of `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target`. Each of these is
refused, rightly (one value is asked for), but its message isn't its reason. On `main`:

```brevity
pair = () -> { return 1, 2 }
Box = *{ @pair = { return 1, 2 } }
b = Box()
@a = {
  v = pair()                        \ "'v' needs a type: nothing gives its value one"
  return v
}
@b = { return k: b.pair() }         \ "A reply's 'k' has no type"
@c = {
  w = () -> pair()
  return k: w()                     \ "A reply's 'k' has no type"
}
```

Expected, as `return k: pair()` says it: "'pair()' replies Integer, Integer, and this takes one
value" (`markCallValues`' `oneValue`, src/validate.js, which meets only an own call in a reply's
field or a typed bind; `typeUntypedBinds` refuses the untyped bind first). The matrix lists each
with today's message (`types/reply_shape_matrix.test.js`, `REFUSED`): change it there with the fix.

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it at run time; `@b` (`k: b.pair()`) and `@c` (`k: w()`) are refused with "'…' replies Integer, Integer, and this takes one value", covered at compile level by `reply_shape_matrix.test.js` (rows 153, 155 of `reply_shapes.js`). `@a` (`v = pair()`, an untyped bind) still says "'v' needs a type: nothing gives its value one", which the matrix's `bound` row expects: whether that is the wanted error is the user's call.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Decision (the user, 2026-12-18)

An untyped bind of a call of several values (`v = pair()`) is refused by its arity, not as a name
with no type: the message says the call replies several values and a bind takes one, and how to
take them apart (`a, b = pair()`). "Write it: 'v T = …'" goes: a typed bind of it is refused too.

## Done

`src/validate.js` (the untyped-bind check): a bind with no type written of a call whose every
reply is positional values, more than one, is refused by their count, with how to take them apart.
A count that varies takes the first, written `a, ... = …` (`a, b = …` is refused there by the
destructure's own arity check). `…` stands for the call: its label drops the call's args. A call
replying a named value (`a: 1`), or no type at all, keeps "'x' needs a type".

Tests: `__tests__/types/type_coercion.test.js` (two, three, and a varying count), the reply-shape
matrix's `bound` row (`__tests__/types/reply_shapes.js`), on js, erlang, rust and browser.

### Probed

The check is the front end's, the same on every target; compiled on js, and the matrix on all.

| Shape | `main` | branch |
|---|---|---|
| `v = pair()` (2 values) | 'v' needs a type: nothing gives its value one. Write it: 'v T = …' | 'pair()' replies 2 values, and a bind takes one. Take them apart: 'a, b = …' |
| `v = three()` | the same | 'three()' replies 3 values, … 'a, b, c = …' |
| `v = vary(1)` (1 or 2) | the same | 'vary()' replies 1 or 2 values, … Take the first: 'a, ... = …' |
| `v = b.pair()` (an instance's) | the same | 'b.pair()' replies 2 values, … |
| `v = w()` (a lambda's, `w = () -> pair()`) | the same | 'w()' replies 2 values, … |
| `x = oneNamed()` (replies `a: 1`) | 'x' needs a type | unchanged |
| `v Integer = pair()`, `return k: pair()` | 'pair()' replies Integer, Integer, and this takes one value | 'pair()' replies 2 values, and this takes one value |
| `a Integer = f(1)`, `f` replying `x` or `x, x` | 'f()' replies Integer or Integer, Integer, … | 'f()' replies 1 or 2 values, … |
| `r Integer = g()`, `g` replying `v: 1` | 'g()' replies v: Integer, … | unchanged |
| `x, y = pair()`; `x, ... = vary(1)` | compile | compile |

Then (the user, 2026-12-18: "same for those"): the typed bind's and a named field's message
(`oneValue`) counts positional values too: "'pair()' replies 2 values, and this takes one value",
"1 or 2 values" where the count varies. A reply with a name in it is shown as written
("'g()' replies v: Integer, and this takes one value"). Tests expecting the old wording updated
(`higher_order`, `reply_untyped_names`, `forwarded_reply`, `return`, `lineal_form`, the matrix's
`named` rows, `returns.md`); the decision in `notes/a-tuple-shape-types-only-a-function-2026-12-16.md`.

