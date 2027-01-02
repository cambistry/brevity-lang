---
created: 2026-12-30
blocked: design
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

## Blocked

Waits on the user's answer to the ticket's Decide. notes/self-is-typed-by-its-class-2026-12-30.md leaves it open.

**Leaning: by the receiver.** notes/class-of-and-self-return-2026-11-23.md already types a whole `self` reply as "the receiver's class wherever the op is called, so an op `Node` declares and `Element` inherits gives an Element on an Element" (`":*"`). A `self` slot typed the same way keeps one rule for `self` in a reply, whole or a slot. Against it: the slot's type would depend on the call's receiver, not the function, so an inherited function's reply type varies by caller, as `returnsSelf` already does.

**Done:** nothing on a branch. **Next (by the receiver):** in src/typing.js, where a call's reply is read, a `self` slot (typed by the declaring class, `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class`) becomes the receiver's class, as `returnsSelf` does for a whole reply. Then a `front` test of the slot's type, and the ticket's runtime test on every target. **Next (by the declaring class):** the refusal's message names `a` as a `Base` and suggests `a as Sub`.
