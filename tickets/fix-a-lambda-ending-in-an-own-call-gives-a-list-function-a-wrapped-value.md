---
created: 2026-12-04
---
# Fix: a lambda ending in a call of its actor's function gives a List function a wrapped value (js)

Found writing `a-lambda-s-captures-are-shared-by-overlapping-calls`. On js:

```brevity
tag = (x Text, k Text) -> "#{k}#{x}"
@tagged = (k Text) -> {
  xs List[Text] = ["a", "b", "c"]
  r List[Text] = List.map(xs) (x) -> { tag(x, k) }
  return r
}
```

`@tagged("p")` replies `[{positional: ["pa"], named: {}, …}, …]`: each element is the call's
reply Object, not its value. Binding it first (`t = tag(x, k)` then `t`) gives
`["pa", "pb", "pc"]`. Erlang and rust give the values.

Test on js, erlang and rust: a block lambda whose tail is a call of the actor's own function, in
`List.map`, `over` and `reduce`.
