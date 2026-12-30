---
created: 2026-12-28
---
# Fix: a call's reply as a call's whole args is not spread into them

Found working `a-tuple-is-refused-as-a-slot-s-value`; `main` (f98984416) has it.

Problem: a tuple standing as a call's positional arg spreads into its args when a name holds it, and
doesn't when a call replies it, for an own function and a constructor alike.

```brevity
made = () -> {
  ...t = (1, 2)
  return t
}
two = () -> { return 1, 2 }
Box = (y Integer, x Integer) -> *{ @get = { return x } }
add = (a Integer, b Integer) -> a + b
@a = { return Box(made()).get() }   // refused; expect it compiles
@b = { return Box(two()).get() }    // refused; expect it compiles
@c = { return add(made()) }         // refused; expect it compiles
@d = {
  ...t = (1, 2)
  return Box(t).get()               // compiles, as it should
}
```

`'Box()' call doesn't match any constructor clause: (Integer, Integer). Got 1 positional.` (`add`:
`doesn't match any function signature`.) The signature check counts the call as one arg before
`spreadTupleArgs` would spread it.

Expect: it spreads either way (notes/tuple-is-no-type-2026-12-23.md).

An instance method's args are their own ticket, `a-tuple-spreads-into-an-instance-method-s-args`.

## Closed (2026-12-29)

Merged into `a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch`.
