---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/anything-excludes-null-and-anything-admits-it
---
# `Anything` should exclude null, and `Anything?` admit it

notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is typed" (the user's
lean, 2026-12-26).

Today: `Anything` includes null: `x Anything = null` compiles, and `x Anything?` compiles too,
meaning the same.

Want:
- `Anything` holds any value but null; `Anything?` holds null as well. `x Anything = null` is
  refused, as `x Integer = null` is.
- Every `Anything` on `main` that can hold null (a slot, a param, a rest param's element, a
  runtime's or a document's `Anything`) found, and made `Anything?` where it must hold null.
- The wire: `ty` for an `Anything?` slot as for any `T?`.
- `front` tests: null refused into `Anything`, taken into `Anything?`; a read of an `Anything?`
  used through `as`.

## Done

- The front end decides it: `assignable` takes into `Anything` no type that holds null
  (`src/assignable.js`). The checks that passed over `Anything` judge it as any type that holds
  no null (`src/validate.js`: a bind, a cell, a write, an arg named or positional, a List's
  element; `src/as_check.js`: a declared reply, or `null as Anything`).
- Null given, or written to a cell, where no null is held is refused for every type: on `main`,
  `g(null)` into an `Integer` param and `c <- null` into a `*P` compiled. A name bound to null
  may be null, so `x = null; y Integer = x` is refused (it compiled on `main`, and `g(x)` was an
  internal error on js).
- The runtimes: each one's tag matcher (js `memberOf`, erlang `type_member_of`, rust
  `type_member_of`/`tag_matches`) refuses a null tag for `Anything` as an arg arrives. Each also
  matches a string union's members one at a time, so `Anything | null` takes a List's tag (rust
  missed it). These matchers were per-runtime already, and check the type the front end sends;
  they decide nothing.
- The wire `ty` of an `Anything?` reply is its value's tag, as for any `T?`
  (`__tests__/types/anything_null.test.js`, on every target).
- Every `Anything` on `main` that holds null: two test params (`type_coercion`'s
  `@thenDefault`/`@grouped`, `values_describe_themselves`'s `@asList`) became `Anything?`.
  `untyped_param_arithmetic`'s null operand is refused at the door. No `Anything` in a runtime or
  document holds null (the DOM's `children: List[Anything]?` holds no null child in any test).
  There are no rest-param slots to change: a rest param's gathering is unbuilt on `main`.
- Docs: `__tests__/types/index.md` states the rule.
- Tests: `__tests__/front/types/anything_null.test.js` (16) and
  `__tests__/types/anything_null.test.js` (js, erlang, rust).

Not covered: a local function's param given null still compiles, as any arg to a local function
does (`a-local-function-s-call-and-an-unbraced-lambda-s-call-aren-t-checked-against-their-params`,
Exterminate).

### Probed

Compiled on js, erlang and rust. Each row agreed on all three targets except where marked.

| Shape | main | branch |
|---|---|---|
| `x Anything = null` (handler) | ok | refused |
| `x Anything? = null` | ok | ok |
| `c *Anything = null` (file) | ok | refused |
| `c *Anything? = null` | ok | ok |
| `c <- null`, `*Anything` | ok | refused |
| `c <- null`, `*Anything?` | ok | ok |
| `g(null)`, `(a Anything)` | ok | refused |
| `g(a: null)`, `(a: Anything)` | ok | refused |
| `g(null)`, `(a Anything?)` | ok | ok |
| `g(null)`, `(a Integer)` | ok | refused |
| local `g = (a Anything)`, `g(null)` | ok | ok (filed gap) |
| class `@g = (a Anything)`, `c.g(null)` | ok | refused |
| `x Anything = h(1)`, `h` gives `Integer?` | ok | refused |
| `x Anything = a`, `a Anything?` | ok | refused |
| `if (a) { x Anything = a … }` | ok | ok |
| `n Integer = a as Integer` | ok | ok |
| `y Anything = a ?? 0` | ok | ok |
| `a * 2`, `a Anything?` | refused | refused |
| `xs List[Anything] = [1, null]` | ok | refused |
| `xs List[Anything?] = [1, null]` | ok | ok |
| `c <- null`, `*P` (term) | ok | refused |
| `() : Anything -> null` | ok | refused |
| `() : Anything? -> null` | ok | ok |
| `() : (v: Anything) -> v: null` | ok | refused |
| `x = null as Anything` | ok | refused |
| `x = null; g(x)`, `(a Anything)` | js internal error, erlang/rust ok | refused |
| `x = null; y Integer = x` | ok | refused |

Run on js, erlang and rust: an `Anything` param refuses a null arg (`unhandled`) and takes a
value; an `Anything?` param takes null and a value, a List's tag included; an `Anything?` reply
is tagged `null` or by its value. Not probed: the browser target beyond the suite, since it
runs the js runtime.

## Sent back from review (2026-12-26)

Null still reaches an `Anything` at run time, on js and erlang (compiled alike on all three
targets):

| Shape | main | branch |
|---|---|---|
| `x Anything = a as Anything`, `a Anything?` | ok | ok; `viaAs(null)` replies `re: { v: null }, ty: { v: 'null' }` |
| `(a Anything?) : (v: Anything) -> v: a` | ok | ok; replies `re: { v: null }` |
| `(a Anything = null) -> a` | ok | ok; called bare, replies `re: null` |
| `c *List = []`, `c <- c \|> List.append(null)` | ok | refused |

`as Anything` lowers to no check (`descFor` in `src/as_check.js` returns null for `Anything`),
yet every maybe-null refusal suggests "assert it with 'as Anything'". The plain `: Anything`
reply from an `Anything?` is refused; the named one isn't. The bare `*List` cell:
notes/map-and-collection-literals-2026-12-26.md says it holds `List[Anything?]`; the branch
reads it as `List[Anything]`. Which way it goes is the user's to confirm.

Before readying again:
1. `as Anything` fails on a null at run time on every target, or the fix text stops suggesting
   it; a runtime test either way.
2. A named reply `(v: Anything)` given a value that may be null is refused, as the plain reply is.
3. A param default of `null` is refused for `Anything`, and for any type holding no null
   (`Integer` not probed).
4. The bare `*List` settled against the note, with the user.
5. A `front` test for each; a runtime test for 1.
