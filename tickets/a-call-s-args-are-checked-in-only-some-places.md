---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/commit/45ea535e2caa4b8596f8a6bf60a8e2eed0a832a9
---
# Fix: a call's args are checked in only some of the places a call stands

Problem: a call of the program's own functions and classes is checked in a braced body and not
elsewhere. Each of these compiles, but the last two, refused wrongly or in the wrong words.

```brevity
add = (a Integer, b Integer) -> a + b
one = (n Integer) -> n
tx = () -> { return "a", 2 }
D = (n Integer) -> *{ @a = { return n } }

@local = { f = (n Integer) -> n; return f("x") }          \ and f(1, 2)
@unbraced = { g = () -> one("x"); return g() }
@spread = { return add(...tx()) }                         \ ex as it runs; a named slot the same
@ctor = { s = "x"; go = () -> D(s).a(); return go() }
@piped = (k Integer) -> {
  r Integer = k |> ((k > 5) -> 0
    y -> y.nope())
  return r
}
@method = { d = D(1); go = () : Integer -> d.nope(); return go() }   \ "No type for this DotCallExpr"

call0 = (f () -> (Integer)) -> { return f() }
@default = { return call0((x Integer = 1) -> x) }         \ refused; expect 1
```

## Expect

1. **Every call's args are checked against its params wherever the call stands:** a local function's
   call, by type and arity, a local hiding the file's of its name (and a param or a value of the name
   hiding it too); an expression lambda's body as a braced one's; a constructor's in a lambda.
2. **A spread reply's values are each checked by their own type,** positional and named. The check and
   the lowering take the reply's parts from one source, the typed tree's `ty`.
3. **A method that doesn't exist is refused in the method check's words** ("'D' has no method 'nope'",
   "'y.nope(…)': an Integer has no method 'nope'"), never "No type for this …". Ask what else that
   path lets through.
4. **A lambda, or `&h`, with a param it can do without serves a slot that gives none:** its type keeps
   the optional group (`([Integer]) -> (Integer)`, notes/optional-params-2026-12-04.md) and
   `assignable` reads it. `@default` replies `1`.

Tests: a `front` test of each refusal; a runtime test of `@default` and of `call0(&h)` on every target.

Open, the user's: a named value in a spread that the callee has no param for (`one(...two())`, `two`
replying `1, k: 2`). `main` refuses it, and this ticket leaves that as it is. On 2026-12-19 a
*forwarded* reply's was to be dropped; notes/several-values-take-the-spread-2026-12-28.md has since
made the spread written, and says nothing of it. Same question:
`a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`, for a service's.

## Merged from

- `a-local-function-s-call-and-an-unbraced-lambda-s-call-aren-t-checked-against-their-params`
- `a-lambda-passed-as-an-arg-is-not-checked-against-its-param`
- `a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args`
- `body-checks-miss-a-lambda-s-constructor-call-and-a-piped-head-s-method`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).

## Branches to draw on

Kept for whoever works this (the user, 2026-12-29): each has a build of its part and its tests, sent
back from review with the steps its ticket lists. They are from before the tree restructure, so likely
to conflict: read them (`git diff main...origin/t/<slug>`) and take what holds, rather than rebasing.
They are deleted when this ticket lands, not before.

| Branch | Commit | Holds |
|---|---|---|
| `t/a-local-function-s-call-and-an-unbraced-lambda-s-call-aren-t-checked-against-their-params` | `351b4ba65256` | `__tests__/functions/arguments.test.js`, `__tests__/functions/rest_param_whole.test.js`, `src/validate.js` |
| `t/a-lambda-passed-as-an-arg-is-not-checked-against-its-param` | `19ec7045252c` | `__tests__/functions/higher_order.test.js`, `src/validate.js` |
| `t/a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args` | `d7aed3be5f01` | `__tests__/functions/reply_as_args.test.js`, `src/as_check.js`, `src/validate.js` |

## Done

On the parent's branch, `t/the-compiler-refuses-what-doesn-t-fit` (83f3dba09).

1. **A body's own function's call** is checked against its params, by type and arity, in the body,
   its blocks and the lambdas in it (`validateBody` adds the body's functions to the signatures it
   checks; a param of the name drops the file's). A local or a value can't share a file
   function's name (a rebind is refused), so a param is the one thing that hides it. **An
   expression lambda's body** (`() -> one("x")`) is validated as a braced one's, which also
   checks its constructor calls and its method calls (`go = () : Integer -> d.nope()` is "'D' has
   no method 'nope'", where it was "No type for this DotCallExpr").
   From the old branch: its approach and its cases. Its change to a rest's named args isn't needed:
   an untyped rest is refused before the check, and a typed one's gathering isn't built.
2. **A spread's parts** (`add(...tx())`, read from `__spreadN`, src/placed_spreads.js) are judged by
   the `ty` the typer gave each part, the same as the lowering reads: positional, named, a held
   tuple's, the pipe's, a method's.
3. **A method called on a param typed once calls are** (a pipe's clause's head, typed by
   `typeLambdaParams` after the bodies are checked) is checked then (`checkLateMethodCalls`): "'y.nope(…)':
   an Integer has no method 'nope'", "'D' has no method 'nope' (available: a)". What else the
   path let through: the same for a class's receiver (it compiled). A guard's clause holds the clauses after it under its
   hidden head (`__clauseN_i`): passed over, since each is judged as written.
4. **A function's type keeps the params it can do without** (`([Integer]) -> (Integer)`, `([by:
   Integer]) -> (Integer)`): `paramsShape` marks a default's `%opt` for a function's type (not
   for an overload's args), and `assignable`'s `clauseFits` reads it: a slot may give fewer
   positionals than the function has, and leave out a named one, where those are optional; a slot
   that may leave one out (`[Integer]`) takes only a function that can do without it. The wire
   tag of such a function already said `%opt` on `main` (unchanged).

Rebased on `main` at a2e511fa6, whose send check (notes/a-send-needs-a-shape-2026-12-29.md) refused
a pipe's clause's untyped head (`D(1) |> (y -> y.a())`), which held its `Anything` placeholder
until after the typer ran: the typer gives it its arg's type at the call (src/typing.js
paramTy, call), and the later retype reads the arg's `ty` (src/validate.js typeLambdaParams);
the method check passes over a guard's copied clause, as the call check did. Its runtime fault
beside a condition clause is `main`'s: filed `fix-a-pipe-s-condition-clause-beside-a-send-to-an-instance-fails-as-it-runs`.

Tests: `front/functions/call_args_everywhere.front.test.js` (new); runtime
`functions/optional_param_slot.test.js` (new: a lambda, `&h` given none and given one, a named
one), green on js, erlang, rust and browser.

### Probed

`main` (fa0ef06b6) beside the branch, compiled on js, erlang and rust: each line the same on all
three. What went from refused to compiling was run: `optional_param_slot`, every target.

| Shape | `main` | branch |
|---|---|---|
| `f("x")`, `f(1, 2)`, `f` a body's `(n Integer) -> n`: the body, an `if`'s branch, a lambda in it | compiles | refused |
| `g = () -> one("x")`, `one` the file's | compiles | refused |
| `go = () -> D(s).a()`, `s` a Text | compiles | refused |
| `add(...tx())`, `tx` replying `"a", 2`; `addn(...tn())` named; `...t = ("a", 2)` then `add(...t)`; `tx() \|> add`; `d.add(...tx())` | compiles | refused, by the part |
| `add(...t2())`, `t2` replying `1, 2`; `addn(...tn())`, `a: 1, b: 2` | compiles | compiles |
| `go = () : Integer -> d.nope()` | "No type for this DotCallExpr" | "'D' has no method 'nope'" |
| `k \|> ((k > 5) -> 0 ↵ y -> y.nope())`; `k \|> (y -> y.nope())`, `k` an Integer | compiles | refused |
| `D(1) \|> (y -> y.nope())`; `D(1) \|> (y -> y.a())` | compiles; compiles | refused; compiles |
| `call0((x Integer = 1) -> x)`, `call0(&h)`, `call0` taking `() -> (Integer)` | refused | compiles; runs, `1` |
| `callOpt(&h)`, `h` `(x Integer, y Integer = 2)`, a slot `(Integer) -> (Integer)` | refused | compiles |
| `call0(&h)`, `h` `(x Integer)` | refused | refused |
| `return &h`, `h` `(x Integer = 1)`: its `ty` | `['%f', { args: [['%opt', 'Integer']], … }]` | the same |
| `@param = (apply Text) -> apply`, `apply` also the file's | compiles | compiles |
| a lambda arg of a wrong param type, a wrong reply, a named slot's; `call1((x) -> x + 1)` | refused; compiles | the same |

Not probed: a service's method (`a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`).
The open question above (a named value in a spread the callee has no param for) is left as it
was: refused.
