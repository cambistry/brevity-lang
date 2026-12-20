---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-sum-of-a-public-class-s-call-and-an-overload-clause-s-call-has-no-type
---
# A sum of a public class's call and an overload clause's call has no type

Found 2026-12-19 probing `a-constructor-is-a-function-returning-an-actor`; `main` (bc61bdc3) has it
in the old spelling too, on every target ("No type for this BinaryExpr").

```brevity
@P = (n Integer) -> {
  twice = n * 2
  *{ @get = { twice } }
}
C = (n Integer) -> *{ @get = { n } }
C << (t Text) -> {
  len = Text.size(t)
  *{ @get = { len } }
}
@go = { @P(2).get() + C("abcd").get() }
```

Each call alone types (`@go = { @P(2).get() }`, `@go = { C("abcd").get() + 1 }`), and so does the
sum when neither constructor binds a local (`@P = (n Integer) -> *{ @get = { n } }`, the clause
`C << (t Text) -> *{ @get = { 4 } }`). The sum's operands are both `Integer`: `@go` replies 8.

Test (js, erlang, rust, browser): the script above, `@go` replying 8.

## Done

- src/typing.js `cellValue`: a cell's first value is looked for in an overload clause's actor
  too (a function's `actorDef`), not only the file's actors. The clause `C << (t Text) -> { len =
  Text.size(t); *{ @get = { len } } }` read `len` as its declared `Anything`, so its `get()` was
  `Integer | Anything`, and a sum with it untyped. Alone, `C(…).get() + 1` passed only because
  that operand's other member was `Integer`.
- `__tests__/classes/constructor_function.test.js`: the ticket's `@mix` (8), and `@clauses`, a
  clause's local returned as a declared `Integer` plus a public class's own clause (23). Green on
  js, erlang, rust and browser; the js project green (389 suites).

### Probed

Compiled on js, erlang and rust, alike on each (`main` 165220cf9, the branch); the runtime rows
run by the test on every target.

| shape | `main` | branch |
|---|---|---|
| `@P(2).get() + C("abcd").get()` (the ticket's) | "No type for this BinaryExpr" | 8 |
| `f = () : Integer -> { return C("ab").get() }` | "declares 'Integer', and a path returns Integer \| Anything" | 2 (in `@clauses`) |
| a public class's own clause, `@Q("abc").get() + 1` | "No type for this BinaryExpr" | 3 (in `@clauses`) |
| `v Integer = C("abcd").get()` | ok | ok |
| a clause's Text local, `C("ab").get() + "!"` | ok | ok |
| `C(t)` given a Text-typed name | the Integer clause, `re: "ab"` (js, erlang) | the same: filed `an-overloaded-constructor-given-a-typed-name-picks-the-wrong-clause` |
