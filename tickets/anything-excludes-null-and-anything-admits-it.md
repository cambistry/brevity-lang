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

### After the send-back (2026-12-26)

The review found null still reaching an `Anything` at run time, and asked for five things:

1. `as Anything` checks as it runs: `descFor` (`src/as_check.js`) gives the descriptor
   `'Anything'` where the value may be null (settled, no check, where its type holds none), and
   each runtime's `as` refuses null for it (js `_bvAsTry`, erlang `bv_as_try`, rust `bv_as_try`),
   a held value (a function, an actor) kept as it is. The fix text's "assert it with 'as
   Anything'" is right now.
2. A named reply (`(v: Anything)`, `(v: Integer)`) given a value that may be null, or null, is
   refused (`checkNullableUses`). Found along the way: a reply through `as` (`-> a as T`) was
   judged by `a`'s type, not T, so `(a Integer?) : Integer -> a as Integer` was refused on `main`
   too. The parser marks such a field `asserted`, and `checkDeclaredReturns` judges it by T.
3. A `null` default for a param whose type holds no null is refused, for every type
   (`checkParamDefaults`; `Integer`, named, a lambda's). A term field's was refused already for
   `Integer` (`term T(x: Integer = null)`), and is now for `Anything` by `assignable`.
4. The bare `List` settled by the note (notes/map-and-collection-literals-2026-12-26.md, "A
   cell's type is its declaration's"): a bare `List` is `List[Anything?]`, everywhere it's
   written (`src/parser.js`). `ofAnything` (`src/type_enc.js`) names a List of any element, of
   either, at the sites that compared its element to `Anything` (the `as` descriptor, decoding,
   `List.join`'s receiver, rust's handlers, and `show`, which writes `List[Anything?]` as
   `List`). One test bound a bare List's `List.first` to `Anything`: it's `Anything?` now
   (`self.test.js`). A bare `Map` waits on `map-type-package`.
5. Tests: `front` cases for each (`__tests__/front/types/anything_null.test.js`, 23); runtime
   ones for `as Anything` (bound, replied, by name) and a bare List holding null
   (`__tests__/types/anything_null.test.js`, js, erlang, rust).

#### Probed

Compiled on js, erlang and rust, `main` beside the branch; each row agreed on all three.

| Shape | main | branch |
|---|---|---|
| `x Anything = a as Anything`, `a Anything?` (handler) | ok | ok; null fails as it runs |
| `(a Anything?) : Anything -> a as Anything` (tail) | ok | ok; null fails as it runs |
| `return a as Anything` (block) | ok | ok |
| lambda `(b Anything?) -> b as Anything` | ok | ok |
| `(a Integer?) : Integer -> a as Integer` | refused | ok |
| `(a Integer?) : Integer -> a as Text` | refused | refused (Text) |
| `(a Integer?) : Integer -> a` | refused | refused |
| `(a Anything?) : (v: Anything) -> v: a` | ok | refused |
| `… -> v: a as Anything` | ok | ok; null fails as it runs |
| `(v: Anything)`, a guard's `return v: a` | ok | refused |
| `(a Integer?) : (v: Integer) -> v: a` (handler, file fn) | ok | refused |
| `(a Integer?) : (v: Integer?) -> v: a` | ok | ok |
| `() : (v: Integer) -> v: null` | refused (render) | refused (no null) |
| `(a Anything = null)` | ok | refused |
| `(a Integer = null)`, positional, named, a lambda's | ok | refused |
| `(a Integer? = null)`, `(a Anything? = null)` | ok | ok |
| `term T(x: Integer = null)` | refused | refused |
| `term T(x: Anything = null)` | ok | refused |
| `term T(x: Integer? = null)` | ok | ok |
| `c *List`, `c <- c \|> List.append(null)` | ok | ok (run: `[null, 1]`) |
| `c *List[Anything]`, `List.append(null)` | ok | refused |
| `(xs List)`, `y Anything = List.first(xs)` | ok | refused (may be null) |
| `(xs List)`, `List.join(xs, ",")` | ok | ok |

Run on js, erlang and rust: `as Anything` of null fails (`as Anything: got null`) bound,
replied and replied by name, and gives a value through; a bare List cell takes null, replied
`re: [null, 1]`, tagged by element. Not probed: a class function's `as` (a class function
taking args doesn't compile bare in the probe's shape on either side).
