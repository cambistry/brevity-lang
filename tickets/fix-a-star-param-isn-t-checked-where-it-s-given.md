---
created: 2026-12-29
---
# Fix: a * param isn't checked where it's given

From `every-name-and-call-has-its-type`'s review (2026-12-29), on `main` too.

Problem: a `*` param's shape is what its uses send it, and src/typing.js (`shapeOf`) lets those sends
through on the claim that it's checked where it's given; it isn't.

```brevity
Box = () -> *{ @who = { return "b" } }
R = (inner *) -> *{
  @p = { return inner.zap() }
}
@go = {
  r = R(Box())        \ compiles: Box has no zap
  return r.p()
}
```

Expect: a construction giving a `*` param an actor whose class lacks a function the param's uses send is
refused there, naming it (as a written profile's is, `wrapped.front.test.js` "construction fails when method
missing"); one of no class known here is refused as a send with no shape.

Tests: a `front` test of the refusal; the wrapped tests passing.
