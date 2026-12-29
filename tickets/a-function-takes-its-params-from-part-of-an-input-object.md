---
created: 2026-11-28
---
# Design: a function should be able to take its params from part of an input Object

Follow-up to `an-as-clause-destructures-the-type-s-construction`, whose `as` and `set` take the
type's value and destructure it in the body. This ticket asks whether the params could do that
destructure: `as Text = (x Integer, y Integer) -> …` on `type Point(Integer, Integer)`, taking only
the fields it names.

Today (probed 2026-11-28, js):

- A partial destructure in a body works: `:a = args`, `(a,) = args`, `a, b, :c = args`
  (`__tests__/core_types/structure.test.js`). A rest param, `(...args)`, takes all the args as one
  Object.
- A call must match a signature exactly. `f = (a: x Integer) -> x` called as `f(a: 1, b: 2)` is a
  compile error ("Got named: a, b"), and so is `(x Integer)` called with two positionals.
- An Object or a typed value passed as the one arg is not taken as the args:
  `f(Object(a: 1, b: 2))` and, with `f = (x Integer, y Integer)`, `f(Point(1, 2))` are compile
  errors ("Got 1 positional").
- There's no spread at a call site: `f(...o)` is a parse error.

Expect: a way for a function's params to take some of the fields of an Object it is given.

Decide:
- The spelling. `(x Integer, y Integer)` already means two params, so taking one value apart
  needs a form of its own: at the params, or a spread at the call site.
- Whether unnamed extras are an error or ignored, given that an exact signature match is the
  rule today.
- Whether it applies to every function, or only where a value of known type is passed.
