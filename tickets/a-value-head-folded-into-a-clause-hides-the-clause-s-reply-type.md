---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-value-head-folded-into-a-clause-hides-the-clause-s-reply-type
---
# A value head folded into a clause hides the clause's reply type

Found reviewing `overloads-are-tuples-b-the-semantics` (2026-12-17); the same on `main`
(a8904869).

A value head (`0 -> …`) is folded into the clause after it of its shape (src/value_clauses.js
`settleGroup`), and the folded clause is typed by the head's reply alone:

```brevity
f (Integer) -> (Text) = (0 -> "z", (n Integer) -> n)
@go = (n Integer) -> f(n)
```

| | `main` | `overloads-are-tuples-b` |
|---|---|---|
| compiles | yes | yes |
| `go(5)` | js `re: 5, ty: Text` | `re: 5, ty: Integer`, all three |
| `t Text = g(5)` in a body | js `re: 5, ty: Text` | js, erlang `re: 5, ty: Text`; rust `ex: as Text: got Integer` |
| `Text.size(f(5))` | js `ex: error` | js, erlang `ex: error`; rust `re: 0` |

`f (Integer) -> (Text) = (0 -> 5, (n Integer) -> "n")` compiles too, and untyped,
`f = (0 -> "z", (n Integer) -> n)` then `t Text = f(n)`. With no value head the check holds:
`((m Integer) -> m, (s Text) -> s)` typed `(Integer) -> (Text)` is refused.

## Want

- A folded clause replies the union of its head's reply and its own.
- A typed name is checked against it: the shapes above are compile errors.
- A call through it is typed by it, on every target; a runtime test on each.

## Done

On `t/a-value-head-folded-into-a-clause-hides-the-clause-s-reply-type`.

- The folded clause replies `if (n == 0) "z" else n`, which the typer types `Text | Integer`
  already; the declared-signature check (`checkFunctionTypeClauses`, src/validate.js) reads
  replies through `returnShapes`, whose inference leaves an `if` with differing branches untyped,
  and an untyped reply passed. `returnShapes` takes the typer's type for an `if` value its parts
  don't type (src/return_shapes.js `valueTy`). The same gap hid a plain lambda's:
  `f (Integer) -> (Text) = (n Integer) -> if (n == 0) "z" else n` compiled; it's refused too.
- Refused: `f (Integer) -> (Text) = (0 -> "z", (n Integer) -> n)` ("… no clause of this overload
  takes and gives that: (Integer) -> (Text | Integer)"), `(0 -> 5, (n Integer) -> "n")`, and the
  untyped overload's `t Text = f(n)` (the union-bind check: "Cannot bind 't Text' to 'f()' — it
  can return Text | Integer…").
- A call replies each clause's value tagged as itself: `mixed(0)` `"z"`, `Text`; `mixed(5)` `5`,
  `Integer`, every target.
- Tests, `functions/value_params.test.js`: the runtime case on every target; the four refusals.
- Filed (Exterminate): `a-union-arg-to-a-builtin-s-typed-param-isn-t-refused` (the ticket's
  `Text.size(f(5))` row: a `Text | Integer` arg to `Text.size` compiles, a param's too, on `main`).

### Probed

| Shape | `main` | branch |
|---|---|---|
| `f (Integer) -> (Text) = (0 -> "z", (n Integer) -> n)` | compiles | refused |
| `f (Integer) -> (Text) = (0 -> 5, (n Integer) -> "n")` | compiles | refused |
| `f (Integer) -> (Text) = (0 -> "z", (n Integer) -> "n")` | compiles | compiles |
| `f (Integer) -> (Text) = (n Integer) -> if (n == 0) "z" else n` | compiles | refused |
| `f = (0 -> "z", (n Integer) -> n)`, `t Text = f(n)` | compiles | refused |
| the same, `f(n)` replied (handler; a private function's call) | js `re: 5, ty: Text` (ticket) | `"z"` `Text`, `5` `Integer`, js, erlang, rust |
| `Text.size(f(n))` | js `ex: error` | the same, js and erlang; rust `1`, `0` (filed) |
| the full js project | — | green (a first try took the typer's type for any value, which typed a live-text template's reply `Actor`; narrowed to an `if`) |
