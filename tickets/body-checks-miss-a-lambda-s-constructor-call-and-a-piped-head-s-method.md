---
created: 2026-12-23
---
# Fix: body checks miss a lambda's constructor call and a piped head's method

Left by `validate-s-body-checks-read-ty`'s review (2026-12-23).

Problem: these are the same on `main` and that branch. Each is a check that should fire but doesn't,
or fires with the typer's internal error instead of the check's own message.

```brevity
C = () -> *{
  @a = { return 1 }
}
D = (n Integer) -> *{
  @a = { return n }
}
@ctor = {
  s = "x"
  go = () -> D(s).a()          // compiles; expect what `D(s)` gets outside a lambda: "'D()' constructor positional arg 1: 'Text' is not assignable to 'Integer'"
  return go()
}
@piped = (k Integer) -> {
  r Integer = k |> (
    (k > 5) -> 0
    y -> y.nope()              // compiles; `y` is typed Integer (decoded), so expect: "'y.nope(…)': an Integer has no method 'nope'"
  )
  return r
}
@oneLine = {
  c = C()
  go = () : Integer -> c.nope() // gives "No type for this DotCallExpr" (the typer's); expect, as in a braced body with an `if`: "'C' has no method 'nope'"
  return go()
}
```

## Expect

- Each case refused with the message its check gives elsewhere, at file level, in a handler, a
  class's function and a lambda alike.
- A `front` test of each refusal (notes/front-end-tests-2026-12-22.md).
- For the third case: a call the typer can't type because its method doesn't exist reaches the
  method check's message, never `No type for this …`. Ask what else that path lets through.

## Closed (2026-12-29)

Merged into `a-call-s-args-are-checked-in-only-some-places`.
