---
created: 2026-11-30
---
# Fix: a lambda that calls an imported function fails

Found in `a-lambda-is-callable-at-its-qualified-address`.

```brevity
use :ping = "S"
@g = {
  f = (n Integer) { r Integer = ping(n); return r }
  x Integer = f(1)
  return x
}
```

Today: the lambda captures `ping` as if it were a local (`#_cap__lambda_0_ping = ping`). On js
`@g` replies `ex: {g: "error"}`, since `ping` is no value there; rust fails to build (`cannot
find value 'ping' in this scope`).

Want: an imported function is reached from a lambda as from the function around it, with no
capture: `f(1)` sends `ping` to `S` and `@g` replies its answer. Every target, with a test.
