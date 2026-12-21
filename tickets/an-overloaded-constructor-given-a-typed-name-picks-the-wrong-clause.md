---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-overloaded-constructor-given-a-typed-name-picks-the-wrong-clause
---
# Fix: an overloaded constructor given a typed name picks the wrong clause

Found working `a-sum-of-a-public-class-s-call-and-an-overload-clause-s-call-has-no-type`
(2026-12-20), on `main` (165220cf9), js and erlang alike (rust not run).

```brevity
C = (n Integer) -> *{ @get = { n } }
C << (t Text) -> *{ @get = { 4 } }
@go = (t Text) -> { C(t).get() }
```

Problem: `{ go: 'ab' }` replies `re: "ab", ty: 'Integer'`: the call took the `Integer` clause,
given a Text. The same through a file function (`size = (t Text) -> { return C(t).get() }`). A
literal (`C("ab")`) takes the Text clause and replies 4.

Expected: `4`, on every target, with a runtime test; and a typed bind (`s Text = …; C(s)`) the
same.

## Done

- src/codegen/constructor_clauses.js `constructorClause`: one picker for an overloaded
  constructor's clause, shared by js (`expressions.js`), erlang and rust (`statements.js`),
  each of which had its own copy reading a type off literals only. An arg's type is its
  typed-tree `ty` (a literal's own where it has none). Of the clauses of the call's arity, the
  exact one wins, else the first that takes the args (`assignable`: an Integer to a Decimal), as a
  function's overload picks.
- rust: `rustConstructorClass` (statements.js) is the one candidate list, used by a bind and by
  a construction in expression position (a lambda's chain receiver), which built the primary
  class. `spawnedClassOf` reads a chain temp's clause off the construction it declares, so a call
  on it goes to that clause's class.
- `__tests__/classes/overload.test.js`: `@byName`, `@byBind`, `@exact` (`D(3)`, the Decimal
  clause first, "int"), `@exactName` (`D(n)`, "int") and `@inLambda` (`h = (x Text) -> { C(x).get() }`,
  4). Green on js, erlang, rust and browser with the constructor, star and instance tests; the js
  project green (10009).

### Answered (2026-12-21)

The review's two faults:
1. **The exact clause wins:** `D(3)` and `D(n)` reply "int" with the Decimal clause first. `D(n)`
   replied "dec" on `main` too.
2. **rust, in a lambda:** fixed (above); `@inLambda` replies 4 on every target.

Rebased onto `main` (af01473c2), clean.

### Probed (2026-12-21)

Run on js, erlang and rust (a scratch test; `main` af01473c2 in a scratch worktree). js and erlang
alike on each; rust where it differs. `C = (n Integer)` / `C << (t Text)` (`@get` n / 4);
`D = (x Decimal)` / `D << (n Integer)` ("dec" / "int").

| shape | `main` | branch |
|---|---|---|
| `D(3).get()` | "int" | "int" |
| `D(n).get()`, `n Integer` | "dec" | "int" |
| in a lambda, `h = (x Text) -> { C(x).get() }; h(t)` | "ab"; rust an error | 4 |
| an untyped bind, `c = C(t); c.get()` | "ab"; rust an error | 4 |
| a class's function, `K().m(t)` with `@m = (t Text) -> { C(t).get() }` | "ab"; rust an error | 4 |
| a file function, a guard then `return C(t).get()` | "ab"; rust an error | 4 |
| an Integer name, `C(n)` | 7 | 7 |

Not probed: named args (a constructor clause is chosen by its positional params alone, on both).
