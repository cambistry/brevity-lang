---
created: 2026-12-08
---
# A lambda over a list of actors replies wrong

From the review of `an-instance-passed-to-an-actor-param`.

```brevity
@Box = *{ @who = { return "public" } }
@go = {
  xs List[Text] = List.map([@Box()], (b Actor) -> b.who())
  return xs
}
```

Expected `re: [['public']]`. js replies `[[['public']]]` (each element the call's reply, wrapped),
erlang `[[null]]`. The same with the param `Anything` or `@Box`, on `main` before that ticket:
a call on an actor inside a list function's lambda isn't unwrapped as one in a body is
(`onUntyped`, src/as_check.js, skips lambdas), and erlang's lambda param isn't read back to the
process.

Tests: `List.map` and `List.filter` over instances, the param `Actor`, `Anything` and the class,
every target.
