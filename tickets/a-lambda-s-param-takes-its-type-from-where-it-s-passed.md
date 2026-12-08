---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lambda-s-param-takes-its-type-from-where-it-s-passed
---
# A lambda's param takes its type from where it's passed

Step 3 of `investigate-every-name-is-typed`'s sequence (its Decision, 2026-12-08). After
`a-function-s-params-are-written`.

A lambda written where it's passed takes its params' types from the param it's passed to: the
receiving function defines the interface. `List.map`, `List.filter` and the rest do it already.
Missing:

- `over` and `reduce` infer the element for the body but never record it on the param (6 test
  files, 3 in the board).
- A `sub` handler's params take the subscribed function's reply (8 test files).

Where nothing types such a param, it's a compile error at the param.

## Done (2026-12-08)

- Built from `main`, beside `a-function-s-params-are-written` (in Review): a lambda bound to a
  name is a local function, that ticket's, and this one leaves it alone.
- `typeLambdaParams` (src/validate.js), after every call is typed: `over`, `reduce` (no seed:
  the element), `List.sort`, a param of a function type (its args), a `sub` handler (its
  function's one reply shape: the actor's own, a dependency's document, an instance's class).
  Then a lambda param nothing typed is refused: `Param 'a' of a lambda in '@go' needs a type`.
- `typeSlotLambdas` also types, while bodies are validated, a `sub` of an own function and a
  lambda passed to a function-typed param of an own function, and validates that lambda's body:
  before, a lambda passed to a user function had its body unchecked, even with its params
  written.
- A slot of `Anything` (an element of a bare `List`) types its param `Anything`.
- Test changes: `bang.test.js`, a lambda param the slot doesn't give (`(i)` to `() => self`)
  dropped, and `(g)` for a slot named `g:` written `(g:)`.
- Follow-up: `types-found-after-the-body-checks-are-checked` (To Do): the late param types are
  not seen by the body checks.
