---
created: 2026-12-28
---
# A call's reply as a call's whole args is not spread into them

Found working `a-tuple-is-refused-as-a-slot-s-value`; `main` (f98984416) has it. A tuple standing as
a call's positional arg spreads into its args (notes/tuple-is-no-type-2026-12-23.md): a name
holding one does, a call replying one doesn't, for an own function and a constructor alike.

```brevity
made = () -> {
  ...t = (1, 2)
  return t
}
two = () -> { return 1, 2 }
Box = (y Integer, x Integer) -> *{ @get = { return x } }
add = (a Integer, b Integer) -> a + b
@a = { return Box(made()).get() }   // refused
@b = { return Box(two()).get() }    // refused
@c = { return add(made()) }         // refused
@d = {
  ...t = (1, 2)
  return Box(t).get()               // compiles
}
```

`'Box()' call doesn't match any constructor clause: (Integer, Integer). Got 1 positional.`
(`add`: `doesn't match any function signature`.) The signature check counts the call as one arg
before `spreadTupleArgs` would spread it. An instance method's args are
`a-tuple-spreads-into-an-instance-method-s-args`.
