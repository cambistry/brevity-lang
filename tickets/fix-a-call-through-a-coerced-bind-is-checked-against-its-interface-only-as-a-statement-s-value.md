---
created: 2026-12-31
branch: t/fix-a-call-through-a-coerced-bind-is-checked-against-its-interface-only-as-a-statement-s-value
---
# Fix: a call through a coerced bind is checked against its interface only as a statement's value

From the review of `fix-a-coercion-s-interface-is-read-by-another-syntax-at-file-and-class-level`
(2026-12-31). On `main` (748ed2e87) and `t/a-send-is-checked-against-its-shape` alike.

Problem: src/validate.js checks a call's args against a coerced bind's interface ("A call through a
coerced bind, checked against its interface") only where the call is an Assign's value, an
ExprStatement or a destructure's source. In a `return`, or inside an expression, an arg of the wrong
type compiles, in a body, at file level and at class level.

```brevity
pass = (x Anything) -> x
fl = pass(5) as { get (key: Text) -> (Integer) }
K = (inner Anything) -> *{
  d = inner as { get (key: Text) -> (Integer) }
  @k = { return d.get(key: 4) + 1 }
}
@body = {
  x = pass(5) as { get (key: Text) -> (Integer) }
  return x.get(key: 4)
}
@file = { return fl.get(key: 4) }
```

Each compiles; `:v Text = x.get(key: 4)` is refused: `Type mismatch: cast 'x' constrains 'get' param
'key' to 'Text', but got 'Integer'`.

Expect: every call through a coerced bind is checked against its interface wherever it stands, a
positional arg too, by the call's typing (src/typing.js), not a statement walk.

Tests: a `front` test of each place in `front/types/coercion_interface`.
