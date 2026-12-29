---
created: 2026-12-29
---
# Fix: a wrong type given to a service, a builtin or a field compiles

Problem: each of these compiles, but the calls of what isn't a function, refused as "No type for this
FunctionCallExpr".

```brevity
use E = "./e" as { echo (Text) -> (Text) }
@service = (k Integer) -> E.echo(k)                 \ and E.echo(5)
@byName = () -> E.echo(t: "a")                      \ unhandled there: its param is positional
@extra = () -> E.echo("a", k: 2)                    \ k is sent on; an own function's call is refused

@builtin = (v Text | Integer) -> Text.size(v)       \ and an `if`'s or a call's Text | Integer

Box = () -> *{ n *Integer = 0 }
b = Box()
@field! = { b.n <- "x" }                            \ and an element's inner_html <- 5

term P(Integer)
@term = { p = P(1); return p(2) }
@union = (k Integer | Text) -> k()
@actor = { k = Box(); return k() }
two = () -> 2
@result = () -> two()()                             \ "'this value' is an Integer, which isn't called"
```

## Expect

1. **A service call's args are judged by its document,** from `options.remotes` or a coercion, naming
   the arg and both types. The check exists (`validateRemoteCall`, `validateLoweredCall`,
   `matchRemoteSigs`, src/validate.js): find why it isn't reached, or judges nothing. A named arg it has no
   param for (`@byName`, `@extra`, `S.f(f: &g5)`, `S.h(...two())`) is refused as an own function's is, unless the
   question of a spread's extra named value (`a-call-s-args-are-checked-in-only-some-places`, Open) is decided the
   other way, for both alike.
2. **A builtin's typed param refuses a union with a member it doesn't take:** "'Text.size' takes a Text,
   got Text | Integer" (`checkTextArgsAndOperands`, src/validate.js). An arg is judged by its `as` where
   it has one: `Text.size(v as Text)` compiles and replies. A pattern slot takes Text and Regex both:
   `Text.contains(t, if (c) "a" else /b+/)` compiles. Null stays `checkNullableUses`'s.
3. **A field set is checked as a cell's own write is,** by the class's cell or the document's settable
   field.
4. **Only a function, `Function` or `Anything` is called:** an allow list, for src/typing.js's
   `VALUE_TYPES`. "'p' is a P, which isn't called"; a union by its type written; a call's result by its
   call, "'two()' is an Integer…".

Tests: a `front` test of each refusal; the two that compile in 2 kept compiling, `Text.size(v as Text)`
run on every target.

Open, the user's: whether an actor may be called (`k()`). Default, unless they say otherwise: refused,
as it has no meaning today.

## Merged from

- `a-service-call-s-args-are-not-checked-against-its-document`
- `a-union-arg-to-a-builtin-s-typed-param-isn-t-refused`
- `a-field-set-s-value-is-not-checked-against-the-field-s-type`
- `a-call-of-a-term-a-union-or-an-actor-isn-t-refused-by-its-type`
- `a-forwarded-reply-s-named-value-into-a-remote-service-s-call-isn-t-dropped`
- `a-function-value-given-by-name-to-another-file-actor-errors`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).

## Branches to draw on

Kept for whoever works this (the user, 2026-12-29): each has a build of its part and its tests, sent
back from review with the steps its ticket lists. They are from before the tree restructure, so likely
to conflict: read them (`git diff main...origin/t/<slug>`) and take what holds, rather than rebasing.
They are deleted when this ticket lands, not before.

| Branch | Commit | Holds |
|---|---|---|
| `t/a-union-arg-to-a-builtin-s-typed-param-isn-t-refused` | `7cf7e2bd89f1` | `__tests__/core_types/text_methods.test.js`, `src/validate.js` |
