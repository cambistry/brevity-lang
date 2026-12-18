---
created: 2026-12-18
---
# Rust: a List's element or a default, in a lambda, doesn't build

Found working `a-call-of-a-function-taken-from-a-list-has-no-type`; the same on `main` (2bfac507).

```brevity
@lam = (n Integer) -> {
  pick = (m Integer) -> {
    xs List[Integer] = [m, 7]
    return xs[0] ?? 0
  }
  return pick(n)
}
```

`lam(5)`: js and erlang reply `5`; rust doesn't build, `expected BigInt, found Value` (twice) in
the inlined lambda's `??`: `List.at` gives a `Value`, its default a `BigInt`. The same in a
handler builds and replies (`functions/function_from_list.test.js`, "an untyped List's element").

Want: it builds and replies `5` on rust, with a runtime test on every target.
