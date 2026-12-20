---
created: 2026-12-19
---
# Rust: a lambda in a local function passing its function param to a List function doesn't build

Follow-up of `a-local-function-s-function-param-passed-to-a-list-function-fails` (accepted
2026-12-19). That branch calls a local function's function param through its value where it's
passed to `List.map` / `filter` / `reduce` / `find`. One step further, a lambda inside the local
function passing the param on:

```brevity
@nested = (n Integer) -> {
  g = (h (Integer) -> (Integer), k Integer) -> {
    inner = (m Integer) -> List.map([m], &h)
    return inner(k)
  }
  return g((x Integer) -> x, n)
}
```

`nested(5)`: js and erlang `[5]`. Rust: `main` refused it at compile ("a map's function has no
value to map to"); with that branch it compiles and cargo fails, E0425, `h` unbound in the
lambda's lifted arm.

## Want

- `[5]` on every target, with a runtime test.
