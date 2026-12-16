---
created: 2026-12-16
---
# A call of an empty overload no clause is appended to is unhandled

Follow-up of `overloads-are-tuples-a-the-paren-syntax` (design: `notes/overloads-are-tuples-2026-12-15.md`,
"`()` is a value wherever a value stands … calling it is `unhandled`").

```brevity
none (Integer) -> (Text) = ()       \ or = Function()
@none = (k Integer) -> {
  v Text = none(k)
  return v
}
```

Today it's refused: "Cannot bind result of 'none' — '()' is not a value" (the void-function check,
`checkVoidFunctionUsage` in src/validate.js, reads an empty overload as a void function). Let through,
no target emits a function for it: js and erlang fail the call by accident (no such function), and
rust doesn't build (`cannot find value 'none'`).

Want: an empty overload with no clause appended lowers to a function of its declared params whose
body is `NoMatch`, so the call is unhandled on every target, as an overload in parens with no
matching clause is (`@strict` in `__tests__/functions/clause_lists.test.js`). A public one
(`@nothing = ()`) is unhandled already.
