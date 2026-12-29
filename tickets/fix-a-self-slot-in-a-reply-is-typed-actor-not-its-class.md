---
created: 2026-12-29
---
# Fix: a self slot in a reply is typed Actor, not its class

Found working `a-reply-held-whole-is-typed-by-what-its-source-says` (2026-12-29), on `main` too.

Problem: `self` standing as one slot of a reply is typed `Actor` (src/type_infer.js, `SelfValue`), so the
name a caller binds it to gives no ops, and a call on it is refused (notes/a-send-needs-a-shape-2026-12-29.md).
A reply of `self` whole is typed by its receiver (`returnsSelf`, src/typing.js).

```brevity
Box = () -> *{
  @pair = { return (self, 5) }
  @get = { return 7 }
}
@localPair = {
  b = Box()
  (a, k) = b.pair()
  v Integer = a.get()     \ "Cannot call 'get': 'a' is Actor, which gives no ops to send"; expect 7
  return (v, k)
}
```

On `t/every-name-and-call-has-its-type`, `classes/public_class.test.js` coerces it (`(a as Box).get()`).

Expect: a `self` slot is typed by the class whose function replies it, as a whole `self` reply is, its wire
tag unchanged (`*`); the call compiles, replying 7, and the test's coercion is taken out.

Tests: a `front` test of the slot's type; `public_class.test.js`'s `@localPair` uncoerced, every target.
