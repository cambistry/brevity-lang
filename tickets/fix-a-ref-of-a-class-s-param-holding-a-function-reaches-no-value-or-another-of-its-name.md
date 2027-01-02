---
created: 2026-12-30
branch: t/fix-a-ref-of-a-class-s-param-holding-a-function-reaches-no-value-or-another-of-its-name
---
# Fix: a `&` of a class's param holding a function reaches no value, or another of its name

Found reviewing `a-call-through-a-function-param-reaches-another-name-than-the-param-s` (2026-12-30); `main` 45ea535e2 has it.

Problem: `&` of a class's construction param that holds a function fails, and where the file has a
function of the param's name, reaches that function.

```brevity
apply = (h (Integer) -> (Integer), n Integer) -> h(n)
double = (n Integer) -> n * 2
tr = (n Integer) -> n * 10
B2 = (g (Integer) -> (Integer)) -> *{ @p = { return apply(&g, 3) } }
B = (double (Integer) -> (Integer)) -> *{ @p = { return apply(&double, 3) } }
```

| | js | erlang | rust |
|---|---|---|---|
| `B2(&tr).p()` | an error | 30 | doesn't build: "cannot find value `g`" |
| `B(&tr).p()` | an error | an error (sent to `#<…:~double>`) | an error |

## Expect

Both reply 30 on every target: a `&name` reaches the binding in scope, the param's (`FnRef.reaches`).

Tests: a runtime test of each on every target.
