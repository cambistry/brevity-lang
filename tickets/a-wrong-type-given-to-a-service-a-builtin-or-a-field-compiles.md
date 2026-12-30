---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/commit/45ea535e2caa4b8596f8a6bf60a8e2eed0a832a9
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

## Done

On the parent's branch, `t/the-compiler-refuses-what-doesn-t-fit`.

1. **A service's call is judged by its document wherever it stands.** Why it wasn't reached:
   `validateBody` checked only a DotCallExpr that was a statement's own value (an `ExprStatement`'s,
   a bind's, a destructure's source), so a reply's, an arrow's value, an `if`'s branch and a lambda's
   went unjudged. Each DotCallExpr in a statement is checked now. `matchRemoteSigs` read an arg's type
   only from a name or a literal; it reads the typer's `ty` now, for a value: a lambda is left to its
   slot (judged by position, as an own call's), and an address (`*c[k]`, typed `Actor`) to its grant.
   A named arg it has no param for is refused as an own call's is ("unexpected: k"), a spread's too,
   as the open question stands (refused).
2. **A builtin's typed param refuses a union with a member it doesn't take** ("'Text.size' takes a
   Text, got Text | Integer"), a param's, an `if`'s, a call's; from the old branch, its cases. A
   pattern takes a Text or a Regex ("… takes a Text or a Regex, got Text | Integer"). An arg's `as`
   is read (`claimedAs`). A null stays `checkNullableUses`'s.
3. **A field set is judged as a cell's own write** ("Cannot set 'b.n *Integer' to a value that is
   Text"): by the document's settable field, else the class's own or inherited cell.
4. **Only a function, `Function`, `Anything` or a constructor's profile (`Actor`) is called**, an
   allow list in src/typing.js: "'p' is a P", "'k' is 'Integer | Text'", "'k' is a Box", "'two()'
   is an Integer", each "…, which isn't called". The default taken for the open question: an
   actor is refused. A singleton keeps its own words ("'S' is an actor, made where it's bound").

Filed: `a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs` (Exterminate):
`Text.contains(t, if (c) "a" else /b+/)` compiles, as asked, and fails as it runs on every target,
`main` too; its runtime test is on that ticket, not here. `a-call-through-a-union-of-functions-has-no-type`
(Inbox): a union of functions called is "No type for this FunctionCallExpr", `main` too.

Tests: `front/types/wrong_type_given.front.test.js` (new); `html/element.dom.test.js`
(`div.inner_html <- 5`, a compile case, dom); runtime
`core_types/builtin_union_args.test.js` (new: `Text.size(v as Text)`, a guarded `Text?`), green on
js, erlang, rust and browser.

Rebased on `main` at a2e511fa6: only a function is called, but one claimed a class in place
(`(k as @Box)(7)`) builds an actor of it, as `main` lowers it (src/typing.js call; `front/types/a_send_needs_a_shape`, `classes/actor_value`).

### Probed

`main` (fa0ef06b6) beside the branch, compiled on js, erlang and rust: each line the same on all
three. Nothing went from refused to compiling.

| Shape | `main` | branch |
|---|---|---|
| `E.echo(k)`, `k` an Integer: an arrow's value, a `return`, a lambda's, an `if`'s branch; `E.echo(5)` | compiles | refused |
| `E.echo(k)`: a statement; a bind | refused | refused, the same |
| `E.echo(t: "a")`; `E.echo("a", k: 2)`; `S.f(1, f: &g5)`; `S.h(...two())`, `two` replying `1, k: 2` | compiles | refused |
| `S.h(by: "a")`; `S.h(...two())`, `two` replying `"a", 2` | compiles | refused |
| `S.h(...two())`, `two` replying `1, 2` | compiles | compiles |
| `Text.size(v)`, `v Text \| Integer`; of an `if` of the two; of a call replying either | compiles | refused |
| `Text.size(v as Text)`; `Text.contains(t, if (c) "a" else /b+/)` | compiles | compiles (the second fails as it runs, filed) |
| `Text.size(t)`, `t Text?` | refused: may be null | the same |
| `b.n <- "x"`, `n *Integer`; `d.inner_html <- 5` (js, the browser's document) | compiles | refused |
| `b.n <- 3`; `d.inner_html <- "Hi"`; `n <- "x"` (a cell's own: refused) | compiles | the same |
| `p(2)`, `p` a term; `k()`, `k Integer \| Text`; `k()`, `k` a Box | "No type for this FunctionCallExpr" | refused by what it is |
| `two()()` | "'this value' is an Integer" | "'two()' is an Integer" |
| `S()`, `S = *{ … }` | its own words | the same |
| `f()`, `f Anything`; `xs()`, `xs List[Integer]`; a union of functions called | compiles; the List's words; no type | the same |
