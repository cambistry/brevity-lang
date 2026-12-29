---
created: 2026-12-27
---
# Fix: an overload of Text against an actor type fails

Found reviewing `an-element-appended-inside-a-function-arrives-as-its-address-text`.

Problem: a call to an overload with a `Text` clause and an actor type's clause fails, given the
actor, on `main` too, at file level as in a function:

```brevity
Box = (n Integer) -> *{
  @n = { return n }
}
kind = (x Text) -> "text"
kind << (x Box) -> "box"
top = Box(1)
@file = () -> kind(top)
```

`@file` replies `ex: { file: "error" }` (js). Overloads between two actor
types pass (`__tests__/functions/overload_in_process.test.js`), as does `Text` against `Integer`.
Other targets not probed.

Expect: `@file` replies `"box"`.
