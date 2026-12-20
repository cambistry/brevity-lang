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
  constructor's clause, used by js (`expressions.js`), erlang and rust (`statements.js`), each of
  which had its own copy. An arg's type is its typed-tree `ty` (a literal's own where it has
  none), judged against each param by `assignable`. The copies read a type off literals only, so
  a name, a param or a call matched the first clause of its arity.
- `__tests__/classes/overload.test.js`: `@byName` (a Text param, `Wrapper(t).kind()`) and
  `@byBind` (`s Text = "a"; w = Wrapper(s)`), each taking the Text clause. Green on js, erlang,
  rust and browser with the overload, constructor, star and instance-failure tests; the js
  project green (389 suites).

### Probed

Run on js, erlang and rust, alike on each (a scratch test; `main` 165220cf9 in a scratch worktree).
`C = (n Integer) -> *{ @get = { n } }`, `C << (t Text) -> *{ @get = { 4 } }`.

| shape | `main` | branch |
|---|---|---|
| `@param = (t Text) -> { C(t).get() }` (the ticket's) | `re: "ab"`, the Integer clause | 4 |
| through a file function, `size = (t Text) -> { return C(t).get() }` | `"ab"` | 4 |
| a typed bind, `s Text = "a"; c = C(s)` | `"a"` | 4 |
| a call's value, `C(Text.upper("ab"))` | `"AB"` | 4 |
| an Integer name, `C(n)` | 7 | 7 |
| an Integer literal into a Decimal clause, `D(3)` (`D << (t Text)`) | 1 | 1 |
