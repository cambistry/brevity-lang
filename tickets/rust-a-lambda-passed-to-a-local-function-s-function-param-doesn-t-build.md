---
created: 2026-12-16
---
# rust: a lambda passed to a local function's function param doesn't build

```brevity
@lambdaArg = (k Integer) -> {
  g = (h (Integer) -> (Integer), n Integer) -> h(n)
  return g((x Integer) -> x + 100, k)
}
```

js and erlang reply 104 for `lambdaArg(4)`; rust fails to build: `error[E0425]: cannot find value
'h' in this scope`. Found probing `overloads-are-tuples-a-the-paren-syntax`; `main` does the same.
