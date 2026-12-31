---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/commit/c95f6d720187c016c97f3219c63384ee1648d9af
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

## Done

On `t/a-held-actor-is-reached-wherever-it-is-held`, this child's commit.

`self` in a class's function, and in a lambda there, is typed as an instance of the class (src/typing.js:
each class's functions mapped to it, `exprTy` `SelfValue` by the function's class). The file actor's, a
singleton's and a block's stay `Actor`. The reply's tag is unchanged (`replyTag` `["Actor", "Integer"]`,
`*` on the wire), and an instance replied out is tagged as before (`:~Box`).

| | js | erlang | rust |
|---|---|---|---|
| `@localPair`, `a.get()` uncoerced | `[7, 5]` | the same | the same |

A refusal naming the type now names the class: "'@k!' declares 'Text', and a path returns K", a writer's
self returned by class `K`'s handler (`front/functions/return_types.front.test.js`).

Tests: `front`: `types/call_reply_types.front.test.js`, "a self slot in a class's reply";
`__tests__/classes/public_class.test.js`'s `@localPair` uncoerced, every target.

## Decision (the user, 2026-12-30)

A singleton's `self` stays `Actor`, as built: a call on it, replied as a slot, takes a coercion (`as`).
