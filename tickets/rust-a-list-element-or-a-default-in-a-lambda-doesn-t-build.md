---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-list-element-or-a-default-in-a-lambda-doesn-t-build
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

## Done

Rust's `toJsonValue` (src/codegen/rust/types.js) wraps an Integer by `bv_bigint_to_value(&…)`
unless the code is already a Value. A fallback's code (`({ let _l = …; if … { default } else { _l
} })`, a Value either way: `isValueCode` knows it) wasn't among those, so the inlined lambda's
reply wrapped it as a BigInt. It's passed through, as a field read is.

Test: `__tests__/functions/function_from_list.test.js`, "a List's element or its default, in a
lambda: its value and in arithmetic", every target: `[5, 6]`.

### Probed

| Shape | `main` rust | branch rust | js, erlang |
|---|---|---|---|
| the ticket's: `return xs[0] ?? 0` in a lambda | E0308 twice | `5` | `5`, unchanged |
| the same plus one (`pick(n) + 1`) | E0308 | `6` | `6` |
| `return xs[1] ?? 0` in a handler (existing) | `7` | `7` | `7` |
