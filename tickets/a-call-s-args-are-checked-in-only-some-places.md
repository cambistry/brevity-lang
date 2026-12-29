---
created: 2026-12-29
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
