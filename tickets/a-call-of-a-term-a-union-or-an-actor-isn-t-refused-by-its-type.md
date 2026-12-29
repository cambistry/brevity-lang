---
created: 2026-12-18
---
# Fix: A call of a term, a union or an actor isn't refused by its type

Follow-up of `a-call-of-a-value-that-isn-t-a-function-isn-t-refused` (accepted 2026-12-18).

Problem: that check refuses a callee by a deny list (`VALUE_TYPES` in src/typing.js: the scalars and
a tuple's shape); every other value's type falls through to "No type for this FunctionCallExpr", on
`main` and that branch alike:

```brevity
term P(Integer)
K = *() -->
  @get = { return 1 }
end K
two = () -> 2
@a = (n Integer) -> {
  p = P(1)
  return p(n)                    \ "No type for this FunctionCallExpr"
}
@b = (k Integer | Text) -> k()   \ the same
@c = () -> {
  k = K()
  return k()                     \ the same
}
@d = () -> two()()               \ "'this value' is an Integer, which isn't called"
```

## Expect

- The check as an allow list: only a function, `Function` or `Anything` is called. A value of any
  other type is refused, "'p' is a P, which isn't called"; a union by its type written.
- Not decided, the user's decision: whether an actor is called (the parent ticket's Work counted "an
  actor" as callable; `k()` on a class's instance has no meaning today).
- A call's result, called, is named by its call: "'two()' is an Integer…", not "'this value'".
- Compile-error tests for each, one source per case.

## Closed (2026-12-29)

Merged into `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`.
