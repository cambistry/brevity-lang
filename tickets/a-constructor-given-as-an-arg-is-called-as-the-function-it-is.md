---
created: 2026-12-22
blocked: design
---
# Fix: A constructor given as an arg isn't called as the function it is

Follow-up of `an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse` (decision 3: "a constructor given as an arg has no name: no family check, its
instances checked by interface"; `notes/an-actor-literal-is-a-value-anywhere-2026-12-22.md`).

Problem: a param typed `Actor` or with a constructor profile (`m (Integer) -> *{ get () -> (Integer)
}`) is called by sending `$new` to its value. That works only for a public class's address
(`use0(@N)`, `classes/actor_value.test.js`). Every function value fails, on `main` as on that
branch:

```brevity
C = (n Integer) -> *{ @get = { n } }
use0 = (m (Integer) -> *{ get () -> (Integer) }) -> m(4).get()
@byClass = { use0(&C) }                            \ js: $new sent to a JS function
@byLambda = { use0((n Integer) -> C(n)) }          \ $new sent to ~_lambda_0
@byLiteral = (k Integer) -> { use0((n Integer) -> *{ @get = { n + k } }) }
```

## Expect

- Each replies 4 (`byLiteral` with `k` 1: 5), a runtime test on every target.
- Decide: **Central design, asked before building:** a constructor is a function
  (`a-constructor-is-a-function-returning-an-actor-2026-12-19.md`), so whether a class's value
  (`@N`, `&C`) is called as a function, or a function value answers `$new`, is what an actor value
  is.

## Blocked

**Question (central design: what an actor value is, yours):** a constructor is a function
(notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md). Given a param typed as a
constructor, which is it?

- **A.** A class's value (`@N`, `&C`) is a function value, and the param's call `m(4)` calls it as
  any function value is called. `$new` goes only to a class reached by its address in another
  program.
- **B.** Every function value answers `$new`: the param's call stays a `$new` send, and a lambda's arm
  (`~_lambda_0`) and a constructor's answer it by calling themselves.

Leaning A: it follows from the note (the constructor *is* the function), and it needs no new op on
lambda arms. Nothing is built yet. On `t/a-function-value-reaches-the-function-it-names`, it would be
that parent's next child.
