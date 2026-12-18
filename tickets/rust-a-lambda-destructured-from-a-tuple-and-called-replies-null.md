---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-destructured-from-a-tuple-and-called-replies-null
---
# Rust: a lambda destructured from a tuple and called replies null

Found probing `overloads-are-tuples-a-the-paren-syntax`; `main` (fd4bbbbf) has it too.

```brevity
@three = (n Integer) -> {
  t = (() -> 1, 2)
  a, b = t
  return a() + b
}
```

js and erlang reply `re: 3, ty: 'Integer'`; rust replies `ex: { three: 'as Integer: got null' }`.

Wanted: `re: 3, ty: 'Integer'` on rust, a runtime test on every target.

## Done

- Rust generated a lambda written as a value outside a List or an arg (a tuple's slot) as its
  body's value in its place (`(() -> 1, 2)` held `1, 2`; `(n, add: (x Integer) -> x + 1)` didn't
  build, `x` unbound). `genRustExpr`'s `Function` case is the lambda's address, what it captures
  stored first (`rustLambdaWireRef`), as a List's element and an arg already were.
- Test: `__tests__/functions/lambda_in_tuple.test.js`, every target: a positional lambda, a named
  one, one capturing the handler's param.

### Probed

js, erlang and rust, `main` (2bfac507) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| `t = (() -> 1, 2)`, `a, b = t`, `a() + b` | js, erlang `3`; rust `ex: as Integer: got null` | `3`, all three |
| `t = (n, add: (x Integer) -> x + 1)`, `m, :add = t`, `add(m)` | js, erlang `5`; rust no build | `5`, all three |
| `t = (() -> n * 10, 1)`, `g, k = t`, `g() + k` | js, erlang `21`; rust no build (the same script) | `21`, all three |
| rust `functions/`, `types/`, `core_types/`, `destructure/` | pass | pass (5605) |
