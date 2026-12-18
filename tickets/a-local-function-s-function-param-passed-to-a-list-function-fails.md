---
created: 2026-12-18
---
# A local function's function param passed to a List function fails

Found reviewing `rust-a-lambda-passed-to-a-local-function-s-function-param-doesn-t-build`
(2026-12-18). On `main` (2bfac507) and that branch alike.

```brevity
@passOn = (k Integer) -> {
  g = (h (Integer) -> (Integer), n Integer) -> List.map([n], &h)
  return g((x Integer) -> x + 1, k)
}
```

Sent `4`: js and erlang reply `ex: { passOn: "error" }`; rust's compile throws `rust: a map's
function has no value to map to`. Written `List.map([n], h)`, the compile error is `'map' requires
a function reference — use &h`.

## Want

- A function param passed on to a List function replies `[5]` on every target: given a lambda,
  given `&f`, in a local function and in the actor's own function.
- A runtime test, every target, beside `__tests__/functions/local_function_param.test.js`.
