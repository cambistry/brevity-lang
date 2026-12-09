---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-reading-a-field-of-a-term-is-unsupported
---
# Rust: a lambda reading a field of a term is unsupported

Found by `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target`, which it blocks. On
`main`, rust:

```brevity
term P(k: Integer)
@f = (pp P) -> {
  w = () -> pp.k                \ braced too; a local `p P = P(k: 1)` captured too
  return w()
}
@g = (a Anything) -> {
  w = () -> a.k
  return w()
}
```

"Unsupported Rust DotAccessExpr on Identifier", replied bare or named. js and erlang compile.
Bound in the lambda (`v Integer = pp.k`) it compiles. Expected: the field's value, as outside a
lambda.

Tests: runtime, every target: a term param's field, a captured term local's, a field of anything.

## Found (2026-12-09)

`fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error` (in Review)
makes each form above compile on rust: a capture is read back as its type there, not always an
`Integer`. What's left once it lands: the runtime tests, every target, and anything they find.

## Done

`fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error` (landed,
994ab99a) is the fix: a capture is read back as its type on rust. This branch adds the tests:
`functions/lambda_bound_value.test.js`, every target: a lambda local reading a field of a term it
captures (bare and braced), of a term param, and of a value of anything. Green on js, erlang and
rust.
