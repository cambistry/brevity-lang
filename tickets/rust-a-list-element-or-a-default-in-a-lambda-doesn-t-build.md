---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-list-element-or-a-default-in-a-lambda-doesn-t-build
---
# Fix: Rust: a List's element or a default, in a lambda, doesn't build

Found working `a-call-of-a-function-taken-from-a-list-has-no-type`; the same on `main` (2bfac507).

Problem:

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

Expect: it builds and replies `5` on rust, with a runtime test on every target.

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

## Sent back from review (2026-12-19)

The `return xs[0] ?? 0` form builds and replies on rust (`toJsonValue` passing a `??` fallback
through as a Value). The same value in its other places in a lambda still doesn't build on rust,
E0308 "expected BigInt, found Value" (`let _lfcall_N: BigInt = { … }`: the inlined lambda's
BigInt slot takes the Value with no `bv_to_bigint`). The same on `main`; js and erlang reply right.

```brevity
@lamWhole = (n Integer) -> {
  pick = (m Integer) -> [m, 7][5] ?? 9
  return pick(n)
}
@lamBound = (n Integer) -> {
  pick = (m Integer) -> {
    xs List[Integer] = [m, 7]
    r Integer = xs[0] ?? 0
    return r
  }
  return pick(n)
}
@lamNull = (n Integer) -> {
  pick = (m Integer | null) -> m ?? 4
  return pick(null), pick(n)
}
```

| shape | js / erlang | rust, `main` and branch |
|---|---|---|
| the lambda's whole value | `9` | doesn't build |
| a typed bind in it | `5` | doesn't build |
| a nullable param's default | `[4, 5]` | doesn't build |
| `(i Integer) -> xs[i] ?? 0`, capturing `xs`, called twice | `[7, 0]` | doesn't build |

### Before readying again

1. The general path: a `??` value landing in an inlined lambda's typed slot, whether the
   lambda's whole value, a typed bind, or a nullable param's default.
2. The four shapes above in the test, every target.

## Closed (2026-12-29)

Merged into `rust-a-local-function-s-reply-is-lost-or-doesn-t-build`. Its branch `t/rust-a-list-element-or-a-default-in-a-lambda-doesn-t-build` is kept until
that ticket lands: don't delete it.
