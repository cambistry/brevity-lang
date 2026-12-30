---
created: 2026-12-30
---
# Fix: self in an inherited function is typed by the base class, so a subclass's op on it is refused

From the review of `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class` (2026-12-30), which types `self`
in a class's function by that class (src/typing.js).

Problem:

```brevity
Base = () -> *{
  @pair = { return (self, 1) }
}
Sub = Base ^ *{
  @two = { return 2 }
}
@inherited = {
  s = Sub()
  (a, k) = s.pair()
  v Integer = a.two()
  return v
}
```

Refused on every target. On `main` (748ed2e87): `Cannot call 'two': 'a' is Actor, which gives no ops to
send`. On `t/a-held-actor-is-reached-wherever-it-is-held`: `'Base' has no method 'two' (available: pair)`.

Expect: not decided.

Decide:
- **By the receiver:** `self` in an inherited function is typed by the class it is called on, as a whole
  `self` reply is (`returnsSelf`, src/typing.js). `a` is a `Sub`, and the call replies 2:
  ```
  → { id: '1', op: 'inherited', fr: 'c' }
  ← { id: '1', re: 2, ty: 'Integer', to: 'c' }
  ```
- **By the declaring class:** `self` is a `Base` there, the refusal is right, and only its message is at
  fault: it should say `a` is a `Base`, and how to reach `two` (`a as Sub`).

Tests: a `front` test of the slot's type; a runtime test, every target.
