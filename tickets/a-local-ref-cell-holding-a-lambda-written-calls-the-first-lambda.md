---
created: 2026-12-18
---
# A local ref cell holding a lambda, written, calls the first lambda

Found reviewing `a-cell-typed-as-a-function-s-signature-isn-t-called` (2026-12-18); on `main`
(e3078268) and that branch alike, js, erlang and rust.

```brevity
@localRef = (n Integer) -> {
  k *() -> (Integer) = () -> 1
  k <- () -> n + 2
  return k()
}
```

`localRef(4)` should reply `6`; every target replies `1`. The call seems taken for a local
function's (a name bound to a lambda written in place), so the write is passed over. A file's
cell of the same type, written and called, replies the written lambda's value on every target.

## Want

- A call through a local ref cell calls the lambda it holds: `6`, with a runtime test on every
  target; also written twice, and written in a lambda the handler calls.
