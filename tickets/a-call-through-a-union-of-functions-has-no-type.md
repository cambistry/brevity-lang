---
created: 2026-12-29
---
# Fix: a call through a union of functions has no type

Found working `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles` (2026-12-29).

Problem: a call of a value whose type is a union of functions is refused as "No type for this
FunctionCallExpr", `main` too.

```brevity
@r = (f (() -> (Integer)) | (() -> (Text))) -> f()
```

The typer's call (src/typing.js) takes signatures only from a function type (`isFn(t)`), so a union
gives none, and the call stays untyped.

Expect: the call replies the union of its members' replies (`Integer | Text`), its args judged against
each member's params.
