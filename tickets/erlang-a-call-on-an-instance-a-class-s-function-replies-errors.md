---
created: 2026-12-28
---
# Fix: Erlang: a call on an instance that a class's function replies errors

Found reviewing `the-js-codegen-sends-every-call-by-its-to` (2026-12-28). On `main` too (44f214efb),
and on erlang alone: js and rust answer.

Problem:

```brevity
Box = (n Integer) -> *{
  @who = { return "box" }
  @mkBox = { return Box(n + 1) }
}
@go = { b = Box(1); c = b.mkBox(); return c.who() }
```

| `go` | js | erlang | rust |
|---|---|---|---|
| replies | `"box"` | `{ go: error }` | `"box"` |

The same with `return class(n + 1)` in place of `Box(n + 1)`, and from a subclass's instance
(`Sub = Box ^ …`). A file function replying an instance was fixed by
`erlang-and-rust-a-call-on-an-instance-a-function-replies-goes-to-null`; a class's function
replying one isn't.

Expect: the instance a class's function replies can be called on every target, in a runtime test
beside `__tests__/self/class_inherited.test.js` (a class's own and an inherited function).

## Closed (2026-12-29)

Merged into `erlang-a-call-on-or-in-an-instance-fails-in-three-places`.
