---
created: 2026-12-20
---
# rust: a destructure in a List function's lambda replies null

Follow-up of `a-call-s-reply-as-an-instance-call-s-one-arg-is-checked-as-one-value-but-passed-on-as-the-args`.

```brevity
mixed = () -> (7, b: "y")

@go = { List.map([1], (i Integer) -> {
  x, b: y = mixed()
  return x
}) }
```

js replies `[7]` (and erlang); rust `ex: "as Integer: got null"`, on `main`. A forwarded reply in a
List lambda (`List.map([1], (i Integer) -> g(mixed()))`) lowers to this destructure and fails the
same way. Want: the destructure's values on every target, tested.
