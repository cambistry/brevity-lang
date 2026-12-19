---
created: 2026-12-19
---
# A local function's call, and a call that is an unbraced lambda's body, aren't checked against their params

Found working `a-lambda-passed-as-an-arg-is-not-checked-against-its-param` (2026-12-19). Both
compile on `main` on js, erlang and rust:

```brevity
@r = {
  apply = (n Integer) -> n
  return apply("x")
}
```

```brevity
apply = (n Integer) -> n
@r = {
  g = () -> apply("x")
  return g()
}
```

Neither call reaches `checkClauseTypes` (src/validate.js). The same call in a braced lambda
(`g = () -> { y Integer = apply("x"); return y }`) is refused: `'apply()' positional arg 1:
'Text' is not assignable to 'Integer'`. Want: every call's args checked against its params,
lambda args included, wherever the call stands.
