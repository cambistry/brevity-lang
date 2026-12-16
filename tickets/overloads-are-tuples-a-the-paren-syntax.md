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

Not probed: an overload in parens as a call's arg beside others, and `<<` of a group (Stage B
makes a group an overload value).

## Sent back from review (2026-12-16)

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

## Blocked

Waits on `a-bound-name-is-never-typed-by-a-raw-tuple-shape`, the user's word (2026-12-16): that one
first.

Done for "Sent back from review" (committed `WIP:` on the branch):
1. A group is an overload only when every entry is a clause, or when one has a pattern (a pattern
   is never a value, so there a value entry is the "Every entry of an overload is a clause" error).
   `groupClausesAhead` in src/parser.js, read by `clauseGroupAhead`. Probed on js, erlang, rust:
   `return (() -> 1, 2)` replies `re: ['#<:one:@0>', 2]`,
   `ty: [['%f', { re: ['Integer'], writes: false }], 'Integer']`; `@two = (n Integer) ->
   ((x Integer) -> x + 1, 2)` replies `re: ['#<:two:@0>', 2]`,
   `ty: [['%f', { args: ['Integer'], re: ['Integer'], writes: false }], 'Integer']`, alike on all
   three; `n |> ((0) -> "z", (m Integer) -> "n")` still an overload. A tuple `(() -> 1, 2)`
   destructured and its lambda called fails on rust, on `main` too: filed
   `rust-a-lambda-destructured-from-a-tuple-and-called-replies-null` (Exterminate).

Next:
- Item 2: those replies as runtime tests in `__tests__/functions/clause_lists.test.js` (every
  target), beside a group of clauses only on one line and one per line.
- Item 3: the Decided section records `fn(())` for the empty tuple only (the user, 2026-12-16).
- js smoke, self-review (the Probed table gains these rows), `review.mjs … --test "npm run test"`.
