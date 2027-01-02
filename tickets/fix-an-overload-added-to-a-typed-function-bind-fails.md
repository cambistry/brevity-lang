---
created: 2026-12-29
branch: t/fix-an-overload-added-to-a-typed-function-bind-fails
---
# Fix: an overload added to a typed function bind fails: erlang doesn't build it, and js fails calling one whose first clause has a default

Found reviewing `a-typed-bind-of-a-function-refuses-one-with-a-param-it-can-do-without` (2026-12-29).

Problem:

```brevity
@plain = {
  f () -> (Integer) = () -> 1
  f << (x Text) -> 2
  return f()
}
@withDefault = {
  f () -> (Integer) = (x Integer = 1) -> x
  f << (x Text) -> 2
  return f()
}
```

| Shape | `main` (278a7effa) js / erlang | `t/the-compiler-refuses-what-doesn-t-fit` (b972fe3a5) js / erlang |
|---|---|---|
| `@plain` | `1` / doesn't build ("syntax error", `brevity_actor_1.erl:117`) | the same |
| `@withDefault` | refused ("function signature mismatch") | `ex: error` / doesn't build |
| untyped, `f = (x Integer = 1) -> x; f << (x Text) -> 2; f()` | `1` / `1` | `1` / `1` |

The untyped bind's overload runs; a typed bind's doesn't build on erlang, and on js its default isn't
given when the call leaves it out. Rust not probed.

Expect: `@plain` and `@withDefault` reply `re: 1, ty: 'Integer'` on every target, as the untyped bind
does. A runtime test of each, every target.

## Done

Commit bb8911670 on `t/fix-an-overload-added-to-a-typed-function-bind-fails`.

- **Against the Expect, by the rule the tests hold:** `@plain` and `@withDefault` are refused, not run.
  - A name declared a function type "is that one type: its clauses are checked against it" (src/parser.js). A clause added to a typed `()` that doesn't fit it is refused (`front/functions/clause_lists`, "a clause appended in a body").
  - `f () -> (Integer) = …` is that one type too, so `f << (x Text) -> 2` gets the same refusal: "'f' is declared () -> (Integer), and this function is (Text) -> (Integer) (line 4)".
  - The Expect came from a review that didn't weigh this rule. If a typed bind should take any clause, as an untyped one does, the typed `()`'s test goes too. That's the user's call, and it isn't made here.
- **Wider than the ticket:** a typed bind with a clause that fits failed on every target:
  - `f (Integer) -> (Integer) = (0 -> 100)`, then `f << (n Integer) -> n + 1`: js and rust answered `f(0)` by the added clause (1, not 100), and erlang failed for 5.
  - Every target replied `ty: "f"`, the added clause's name for its type. A typed `()` with an added clause gave the same `ty`.
  - On `main`, `f << (0 -> 100)` added to a typed `()` was refused with a wrong type ("a rebind keeps the name's type, () -> ()").
- **Cause:** src/parser.js `settleClauseCalls` lifts a body's overload (an untyped name bound to a group or added to) into one overload of the actor. It left out a name declared a function type, so an added clause stood as a bind of its own, which each codegen read its own way.
- **Fix:**
  - A declared name with added clauses is lifted as an untyped one is, all its clauses.
  - Each clause is marked with the name's type and its statement's line (`declaredAs`). validate.js checks it as it checks a clause added to a typed `()`, the names it reads of its function aside (they go as leading params).
  - Each codegen still has its own handling of a body's `append` bind (js statements.js, erlang statements.js, rust statements.js and types.js). Whether anything still reaches them after this branch isn't checked. They stay.
- **Tests:**
  - `functions/clauses_added_to_a_typed_bind.test.js`, on every target: the bound clause and the added one answering; a typed `()` added to; a group added, then a clause; a clause reading its function's names; an added clause's default.
  - `front/functions/clause_lists.front.test.js`: the ticket's two forms refused.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `@fit` (typed group, a clause added), `f(0)` / `f(5)`, main | 1 / 6, `ty: "f"` | 100 / error | 1 / 6, `ty: "f"` |
| the same, branch | 100 / 6 | 100 / 6 | 100 / 6 |
| `@fitEmpty` (typed `()`, a clause added), `f(0)` / `f(5)`, main / branch | 1 / 6, `ty: "f"` / `ty: "Integer"` | same | same |
| `@group` (typed `()`, a group then a clause added), 0 / 5, branch | 100 / 6 | 100 / 6 | 100 / 6 |
| `@reads` of 10; `@defaulted`, branch | 21; 58 | 21; 58 | 21; 58 |
| `@plain` `f()` and `f("a")`, main | 1, 1 | doesn't build | 1, 2 |
| `@plain`, `@withDefault`, branch | refused (line 3) | refused | refused |
| tests: the new test on 4 targets; front; js; erlang; rust | 28; 6050; 5141; 5141; 5141 passed, shuffled | | |
