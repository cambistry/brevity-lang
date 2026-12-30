---
created: 2026-12-01
---
# Fix: a forwarded reply of a union goes out untagged, not tagged by its value

From `a-forwarded-reply-carries-the-ty-it-came-with`.

Problem: a reply that forwards a call's reply whole is tagged statically with the called function's
one known shape (`src/call_types.js` markForwardedReplies). When the function returns different
types on different paths, there's no one shape, and the forward goes out untagged:

```brevity
C = *{
  @m = (b Boolean) {
    if b { return "x" }
    return 9
  }
}
@inClass = (b Boolean) {
  c = C()
  return c.m(b)          // today: re: ['x'] or [9], no ty; expect its ty
}
```

`__tests__/functions/return_shapes.test.js` ("in a class", twice) records it as it is today.

Expect: the forwarded reply says the tag the reply came with, on js, erlang and rust. That needs the
tags carried with the reply through the bind at runtime: js can keep them on the Object
(`positional_types`, `named_types`); erlang's Object is `{Pos, Named}` and its in-process replies
carry values only (`{bv_reply, Id, Re}`), and rust's `await_response` likewise.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a forwarded reply of a union, its Text`
- `a forwarded reply of a union, its Integer`

## Closed (2026-12-29)

Merged into `a-dynamic-value-is-read-by-its-slot-s-type`.
