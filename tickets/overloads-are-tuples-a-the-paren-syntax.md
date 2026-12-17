---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/overloads-are-tuples-a-the-paren-syntax
---
# Overloads are tuples, Stage A: clause lists in parens

Stage A of `overloads-are-tuples` (design: `notes/overloads-are-tuples-2026-12-15.md`, "Building
it"). Syntax only: every clause list means what it does today.

```brevity
v Integer = k |> (
  "enter" | "esc" -> 1
  (t > 5) -> 3
  else -> 4
)
```

Want:
- The `(` branch of primary-expression parsing takes clauses (`clauseAhead`, `parseClause`) and
  hands them to `lowerClauseList`, as the `[` branch does today; that branch loses its clauses, so
  `[ "a" -> 1 ]` fails as an ordinary parse error (no detector).
- One clause per line, or comma-separated on one line; several bare heads (`0, y -> y`) only as a
  whole line of a multi-line group, `((0, y) -> y, else -> 0)` on one. A group of one clause is
  that function.
- `[&f, &g]` is a List: calling it is an ordinary type error. A bare value entry in a List is a
  List element. Each with a test, replacing today's internal error
  (`No type for this FunctionCallExpr`).
- **`()` is a value wherever a value stands:** the empty tuple, which is the empty overload.
  Today it parses only as `() -> …`, `f()` and `return ()`; `x = ()` is "Unexpected token in
  expression: RPAREN". The typed empty overload is `f (Integer) -> (Text) = ()`; `Function()`
  stays beside it. A call of an empty overload is `unhandled`.
- **`() |> fn` calls `fn` with no args** (`fn(())`, a tuple alone in a call's parens being its
  args): with `fn = () -> "winning"` it replies `"winning"`, bare `fn` or `&fn`. The `fn(())` half
  is `a-tuple-alone-in-a-call-s-parens-is-its-args`'s rule: built there, or here if it hasn't
  landed.
- Migrated in one piece: `__tests__/functions/clause_lists.test.js`, the `|> [` uses in
  `__tests__`, the `= []` empty overloads, `__tests__/functions/overload.md`,
  `__tests__/classes/index.md`, `kanban/speculative/board.bv` and its README.
- A test that each paren form keeps its reading: grouping, a tuple, lambda params, a lambda in
  parens.
- Gate: generated code identical to `main`'s over the migrated tests; `npm run test` green.

## Decided (the user, 2026-12-15)

- **`fn(())` is `fn()` for the empty tuple only** (the user, 2026-12-16). The general rule, a tuple
  alone in a call's parens is its args, is `a-tuple-alone-in-a-call-s-parens-is-its-args`'s, after
  `a-bound-name-is-never-typed-by-a-raw-tuple-shape`.

- **The term is "overload"** in errors and docs, from this stage on ("In an overload, …").
- **`= ()` and `Function()`** both spell the typed empty overload.

## Done

- **Parser** (src/parser.js): the `(` branch takes clauses (`clauseGroupAhead`, `parseClauseGroup`
  → `lowerClauseList`): a group whose first entry is a clause, and either a pattern (a literal, a
  condition, `else`, a literal among params `(0, y)`) or one of several entries, a line or a comma
  apart. One function alone in parens, on one line or a line of its own, is that function (bound
  to a name, `unwrapLoneFunction`: `f = ((x Integer) -> x * 2)` failed on `main`). `[ … ]` lost its
  clauses: `[ "a" -> 1 ]` is an ordinary parse error. `@op = ( … )` and `|> ( … )` take a group;
  `|> &fn` calls `fn`.
- **`()`** is the empty tuple wherever a value stands (an `ObjectConstructor` of no args, typed `()`;
  replied `re: [], ty: []` on every target). Bound whole (`f = ()`, `f (Integer) -> (Text) = ()`, `@f = ()`),
  it's the empty overload, as `Function()` is. `f(())` and `() |> f` are `f()`: only the empty
  tuple, since `a-tuple-alone-in-a-call-s-parens-is-its-args` (not landed) collides with
  `sum((n, 2))` in `__tests__/core_types/tuple_parens.test.js`; that ticket keeps the general rule.
  A `()` followed by more is no empty reply (`return () |> fn`, `-> () |> fn`).
- **Errors** say "overload" (src/clause_lists.js, src/validate.js); "a clause of names alone is the
  last" checked after the arity and type checks. A List is never called: an encoded List type is
  caught too, so `fns = [&f, &g]` at file level is "'fns' is a List, which isn't called: an overload
  is written in parens, '(head -> value, …)'" (was `No type for this FunctionCallExpr`).
- **Fixed on the way** (each a `main` gap): a tuple bound to a scalar or a List type is refused
  (`y Integer = (1, 2)` compiled); arithmetic on a function or a tuple is the operator's error
  (`1 + &f` was `No type for this BinaryExpr`); rust copies a name passed to an inlined local
  call (`f(n) + h(n)` moved `n`).
- **Settled for the suite** (red after the rebase, two full runs):
  `erlang-a-set-through-a-child-block-may-reply-before-its-subscription-update`, a race on `main`;
  a class block drains a forwarded subscription's update before answering a write it passed to
  its base (src/codegen/erlang/preambles.js, `bv_base_set_local_`).
- **Migrated:** clause_lists, slot_lambda_params, if, return_unhandled, super and void_return
  tests (the last: `()` is a value, so its "non-assignable" cases became the empty tuple's errors),
  `__tests__/functions/overload.md`, `__tests__/classes/index.md`, `kanban/speculative/board.bv` and README.
- **Gate:** main's scripts in the migrated test files, compiled by `main`, beside the same in parens
  compiled by the branch: 42 of 57 byte-identical on js, erlang and rust; the 15 others differ only
  in the renamed error text.
- **Follow-ups filed:** `a-call-of-an-empty-overload-no-clause-is-appended-to-is-unhandled` (a call
  of `none (Integer) -> (Text) = ()` with no clause: refused as on `main`; public `@nothing = ()` is
  unhandled), `an-untyped-empty-overload-has-no-type` (To Do);
  `a-local-overload-called-as-the-reply-replies-ty-f`,
  `rust-a-lambda-passed-to-a-local-function-s-function-param-doesn-t-build` (Exterminate).

### Probed

`main` is the `[ … ]` form (or `Function()`), the branch the `( … )` form. "same code": generated
code byte-identical on all three targets.

| Shape | main js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `\|> ( … )` in a class's function, a lambda, a whole function value, an untyped bind, a guard and a tail, a named reply | compile; same code | run: 1, 2, 3, 4, 9 / 5, `n: 6`, 0 on all three |
| file-level and public overload, one per line (`clause_lists.test.js`) | run | run, same code |
| one line, comma-separated: `((0, y Integer) -> y, else -> 0)` | error | run: 7, 0 on all three |
| one function in parens, bound at file level, public, in a body, on a line of its own | error | run: 13, 8, 12, 38 on all three |
| `() \|> fn`, `() \|> &fn`, `fn(())`, `x = () \|> fn` at file level and in a body | error | run: `"winning"`/`"w"` on all three |
| `@nothing = ()` called | error | `unhandled` on all three |
| `return result: ()` | error | `re: { result: [] }, ty: { result: [] }` on all three |
| `f = ()` / `= Function()` in a body, appended, called as the reply | `ty: 'f'` (js, erlang) | same: filed |
| `y Integer = ()`, `1 + ()`, `noop(())` | error | error, each its rule's message |
| `[&f, &g]` called, file level and body | internal error / error | List error |
| a lambda passed to a local function's function param (rust) | doesn't build | same: filed |
| `return (() -> 1, 2)` (a tuple led by a lambda; review) | `re: ['#<:…:@0>', 2]` | same, js erlang rust |
| `-> ((x Integer) -> x + 1, 2)`, a whole value | same tuple, `%f` with args | same, js erlang rust |
| `n \|> ((0) -> "z", (m Integer) -> "n")`, clauses only on a line | an error (`[ ]` form there) | overload: "z", "n" |
| `t = (() -> 1, 2)`, `a, b = t`, `a() + b` | rust: "as Integer: got null" | same: filed `rust-a-lambda-destructured-from-a-tuple-and-called-replies-null` |
| `n \|> ((x Integer) -> x + 1)`, bound, on a line of its own, a guarded block; `() \|> (() -> n)`; `((x Integer) -> x + 10)(n)` whole and bound (second review) | error ("The right of '\|>'…"); the call bound fails on `main` too | 4, 14, 1/4, 3, 13, 23 on all three |
| `f = (0 -> "z", else -> "o")` and the like bound in a handler's body, a class function's; one per line in a body | error; `f = [ … ]` in a body: js `#<:>`, rust doesn't build | "z"/"o", 1/2, "n", "Z"/"O" on all three |
| a group of lambdas alone, at file level, in a body, replied, a whole body, piped, one per line | error (a parse error) | "a clause that takes any value … is the last", each |
| `return if (n > 0) () else ()`, `… (1, k: "a") else (2, k: "b")` | error | `re: [], ty: []`; `ty: ['Integer', {k: 'Text'}]` on all three |
| `x = ()` then `x == ()`; `x () = ()`, `c *() = ()`; `[(), ()]` | error | each refused, its rule's message |
| `() == ()`, `a == b` of two tuples | `a == b`: js false, erlang true, rust doesn't build | same: filed `two-tuples-compared-with-differ-by-target` |
| `h (Integer) -> (Text) = ()` / `k = ()` at file level, `f = ()` in a body, called, never added to | `Function()`: "'()' is not a value" | "… is the empty overload, and no clause is added to it …" |
| `[(x Integer) -> x * 2, n]`, its size | compiles | 2 on all three |
| `[&f, n]` replied | rust tags the function `Text` | same: filed `rust-a-function-in-a-list-of-mixed-types-is-tagged-text` |
| `xs[1]` of a List | js error, erlang and rust don't build | same: filed `a-list-indexed-with-brackets-compiles-to-broken-code` |
| `[&f](n)`; `f (Integer) -> (Text) = []` | internal error; "function signature mismatch" | "A List isn't called …"; "… got a List, which isn't a function: the empty overload is '()'" |
| `x Integer \| null = (1, 2)`; `p Point = (1, 2)` / `= 1, 2` | compile (`Point` coerced to `Point(1, 2)`) | "Cannot bind …" |
| `((0, y) -> y, else -> 0)`; `(a, b) \|> ((0, y Integer) -> y, else -> 0)`; `a \|> (0 -> 1, else -> 2)` of a Text | "Param '__clause1' …", "'__clauses0()' call …" | "Argument 2 of the overload 'one' …", "An overload in parens doesn't match …", "the overload passes its argument 1 a Text …" |
| a class function's param named as a file cell, given to a local function | js and rust `error` | same: filed `a-class-function-s-param-named-as-a-file-cell-reads-the-cell-in-a-local-call` |

Not probed: an overload in parens as a call's arg beside others, and `<<` of a group (Stage B
makes a group an overload value); browser and dom (the full suite runs them); `() |> (else -> 1)`,
an `else`-only group given no args, still refused ("An overload in parens doesn't match …"): `else`
taking any arity is Stage B's (the note's "Entries").

## Answered: sent back from review (2026-12-16)

Done: 1. a group is an overload only when every entry is a clause, or one has a pattern
(`groupClausesAhead`, src/parser.js); 2. runtime tests on every target in
`__tests__/functions/clause_lists.test.js` ("a group with a value among its entries is a tuple",
"a group of clauses only, on one line, is an overload"); 3. the decision recorded above.

### As sent

**A tuple led by a lambda is read as an overload where it's replied.** The branch takes a group
as an overload when its first entry is a clause and it has several entries; the note says a
clause group is one "whose entries are clauses", every one. Precedence isn't in question: a
lambda's body ends at the comma in both readings (the user, 2026-12-16). Probed on js; the errors
are the parser's, so every target:

| Shape | main | branch |
|---|---|---|
| `return (() -> 1, 2)` | compiles | "Unexpected token in expression: RPAREN" |
| `return ((x Integer) -> x + 1, 2)` | compiles | "Every entry of an overload is a clause: 'head -> value'" |
| `@go = (n Integer) -> (() -> 1, 2)` | compiles | "Unexpected token in expression: RPAREN" |
| `t = (() -> 1, 2)`, `a, b = t`, `return b` | 2 | 2 |
| `t = ((x Integer) -> x + 1, k: 2)`, `a, k: k = t`, `return a(n) + k` | 8 (n = 5) | 8 |

**`fn(())` for the empty tuple only stands** (the user, 2026-12-16). The general rule, a tuple
alone in a call's parens is its args, collided with `tuple_parens.test.js`'s
`sum = (o (Integer, Integer))` called `sum((n, 2))`. That param is no longer a legal form: a raw
tuple shape types only a function's args and reply, never a bound name
(`notes/a-tuple-shape-types-only-a-function-2026-12-16.md`). Removing such forms is
`a-bound-name-is-never-typed-by-a-raw-tuple-shape` (To Do); the general rule stays
`a-tuple-alone-in-a-call-s-parens-is-its-args`'s, after it. Not this ticket's.

Before readying again:
1. A group is an overload only when every entry is a clause; any entry that's a value makes it a
   tuple, wherever it stands: bound, replied, a lambda's whole body, an argument.
2. Tests: `return (() -> 1, 2)` and `-> ((x Integer) -> x + 1, 2)` reply their tuples (a runtime
   test, every target); a group of clauses only, on one line and one per line, is still an
   overload.
3. The decisions record `fn(())` for the empty tuple only, the user's, 2026-12-16.


## Answered: sent back from review (2026-12-16, second)

1. A function in parens called where it's written, `|>` or `(…)(n)`, is lifted as an overload
   is (`settleClauseCalls`, src/parser.js; a lambda of one value replies it); runtime tests on
   every target. `if.test.js`'s case stays `toThrow`: it tests `if (c) -> v`, no form, and fails
   there.
2. A clause group wins over a tuple in a body's bind (`atParenObject`). An overload's body is a
   `Return`, as a lambda's, and a `Reply` where it becomes a named function (`asNamedBody`,
   src/clause_lists.js): a body-bound overload replied `#<:>` on js and didn't build on rust,
   one per line and on `main` too. Runtime tests, a handler's and a class function's.
3. A typed name takes any value in its argument (the heads share a type), so the "takes any value
   is last" check counts it, unless its clause can `return unhandled`. A group of lambdas alone is
   that error wherever it stands: tests in six positions.
4. A tuple built in a reply is tagged from its value on erlang and rust (`ty: []` for `()`). A
   bare read of an empty overload is refused (src/bare_calls.js); `x ()`/`c *()` are raw shapes;
   `[(), ()]` refused. Tests for each.
5. A call by name of an empty overload never added to is a compile error (`checkEmptyOverloadCalls`,
   src/validate.js), so rust has nothing to emit; the file-level `'()' is not a value` is gone.
   `overload.md`: unhandled from outside (`@f = ()`), a failed call inside a function, as any
   overload's unmatched call.
6. A List's lambda element is a function value on rust (its `expr` was taken for the element).
   Tests: a lambda and a bare value in brackets are two elements; `[&f](n)`; the `= []` message.
7. A tuple fits no declared type but a shape: a union, a term (the "Slice 9" coercion of
   `p Point = (1, 2)` into `Point(1, 2)` removed, src/extract_passes.js:
   `notes/term-declares-a-value-type-2026-12-08.md`, a term is its own type). Tests.
8. Errors name an overload's args by place and an overload in parens by its form; `overload.md`'s
   example is `((0, y Integer) -> y, else -> 0)`. Tests.
9. The section heading reads "Overloads in parens".

### As sent

The first send-back's three steps are done (`79f01076`). An independent review of `79f01076`
against `origin/main` (bracket form on `main`), plus my check of findings 1–3 on js, found:

1. **Miscompile: piping into one function in parens.**
   `@go = (n Integer) -> n |> ((x Integer) -> x + 1)`, also `v Integer = n |> ((x Integer) -> x * 3)`,
   the lone form on a line of its own, `return () |> (() -> 1)`. `main`: refused ("The right of
   '|>' is a call or a function"). Branch: compiles on all three, replies `ex: { go: "error" }` on js
   and erlang. The `|> (` branch takes any Function, but `settleClauseCalls` lifts only a
   `clauseList` callee: js emits `await ("#<:go:@0>")(…)`. The note's "a group of one clause is that
   function" makes it the documented form. `if.test.js`'s migrated case is this shape and asserts
   only `toThrow`. Also newly compiled and failing the same way: `((x Integer) -> x + 1)(n)` as a
   whole body (`main`: a parse error; `v Integer = ((x Integer) -> x + 1)(n)` fails on `main` too).
2. **Regression: a one-line overload bound in a body doesn't parse.**
   `f = (0 -> "z", else -> "o")`, `f = ("a" -> 1, else -> 2)` in a handler's body and a class
   function's: "Expected RPAREN, got -> '->'" (a typed first clause: "Unexpected token in
   expression: KEYWORD 'else'"). `main`'s `f = [0 -> "z", else -> "o"]` compiles. In a body
   `parseRHSValue` → `atParenObject()` sees the top-level comma and takes `parseParenObject` before
   the clause-group check. Multi-line in a body, a typed bind, file level, class level, `|>`, a reply
   and a whole body all work; the tests have one-line groups only at file level and under `|>`.
3. **A group of lambdas reads differently by position.**
   `return ((x Integer) -> x + 1, (y Integer) -> y * 2)`: `main` a tuple of two functions
   (`re: ['#<:go:@0>', '#<:go:@1>']`); branch one overload, typed by its first clause, its second
   unreachable (both take any Integer) and unflagged (the "takes any value is last" check ignores
   typed heads). Bound, `t = (f1, f2)` is a tuple in a body (finding 2's path) and an overload at
   file level (`a, b = t` refused, `t(5)` is 6). By the user's rule an overload is a tuple of
   clauses, so the overload reading is intended: it must hold in every position.
4. **`()` by target, and uses that fail at run time.**
   `return if (n > 0) () else ()`: js `re: [], ty: []`; erlang `ty: "Tuple"` (the ticket claims
   `ty: []` everywhere). `x = ()` then `return x == ()`: compiles, `ex: error` on js and erlang.
   `x () = ()` (a local typed by the empty shape): js runs, erlang `ex: "'x': the destructure got 0
   values for 1"`, rust "internal: a value reached rust codegen with no type"; under
   `a-tuple-shape-types-only-a-function-2026-12-16.md` a raw shape types no name (`main` takes
   `x () = 5` too). `c *() = ()` compiles. `[(), ()]` is refused ("a List's elements are values,
   never a tuple"): beside "`()` is a value wherever a value stands", a question for the user.
5. **A call of the empty overload isn't `unhandled` outside `@op = ()`.** File level `f = ()` then
   `f(n)`: "Cannot use result of 'f' as a return value — '()' is not a value", against `()` being a
   value. In a body, `f = ()` or `f (Integer) -> (Text) = ()` called: compiles, `ex: error` on js
   and erlang (as `Function()` on `main`); the Probed table says "refused as on main".
   `__tests__/functions/overload.md` says "Calling an empty overload is unhandled."
6. **Asks without a test or fix.** "A bare value entry in a List is a List element … with a
   test": none (`xs = [(x Integer) -> x, 2]` compiles, untested). "replacing today's internal error
   `No type for this FunctionCallExpr`": still there for a List literal called directly,
   `[&f](n)` (the check covers only an Identifier callee). The old empty form
   `f (Integer) -> (Text) = []` fails with a bare "function signature mismatch".
7. **The tuple-bind refusal misses two cases** ("fixed on the way"): `x Integer | null = (1, 2)`
   compiles; `term Pair(Integer, Integer)` with `x Pair = (1, 2)` compiles (a term is nominal, and a
   tuple passed to a term param is refused).
8. **Internal names in errors.** `one = ((0, y) -> y, else -> 0)`, the example in `overload.md` and
   this ticket: "Param '__clause1' of 'one' needs a type…" (only `(0, y Integer)` works).
   `f = (⏎ a, b -> a + b ⏎)`: "Param '__clause0'…". `() |> (else -> 1)` and
   `(a, b) |> ((0, y) -> y, else -> 0)`: "'__clauses0()' call doesn't match…" (the last fails on
   `main` too).
9. Nit: `src/parser.js:2189` heads its section "Clause lists".

Not probed: rust at run time (compiled only), browser and dom, the gate's 42 of 57, `<<` of a group
beyond one compile, a `-->` lineal body in a group.

Before readying again:
1. `n |> ((x Integer) -> x + 1)` (and the other shapes of finding 1) calls the function, every
   target: a runtime test, replacing `if.test.js`'s `toThrow`.
2. A one-line overload bound in a body parses, a handler's and a class function's: a runtime test.
3. A group of lambdas alone is an overload in every position (bound in a body, at file level,
   replied, a whole body), a later clause no earlier one leaves reachable flagged: tests.
4. `()`'s `ty` is `[]` on erlang, as on js (a reply is a tuple position); a test that `[(), ()]` is
   refused (the user, 2026-12-16: `()` is not a value but a zero-length value holder, standing
   where a tuple stands, never as a List element; `notes/overloads-are-tuples-2026-12-15.md`).
   Not this ticket's: `x () = ()` and `c *() = ()`, names typed by the empty shape, are
   `a-term-s-field-typed-by-a-tuple-shape`'s; `x == ()`, and `==` of tuples generally
   (`(n, 2) == (n, 2)` newly compiles), is no part of the paren syntax.
5. `overload.md` claims `unhandled` for a call of an empty overload only where it's so, naming the
   follow-up that makes the rest so; the file-level message doesn't say `()` is no value.
6. A test that a bare value in a List is an element; `[&f](n)` an ordinary error; the old `= []`
   empty form's error saying what it is.
7. `x Integer | null = (1, 2)` and `x Pair = (1, 2)` refused, with tests.
8. No `__clause`/`__clauses` name in an error: the user's names, or the form.
