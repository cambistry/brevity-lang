---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-an-inlined-lambda-s-arg-from-a-private-call-mistypes
---
# rust: an inlined lambda's arg from a private call mistypes

```brevity
h = (n Integer) -> n + 1
@go = (n Integer) -> {
  f = (j Integer) -> j * 2
  r Integer = f(h(n))
  r
}
```

doesn't build on rust: the inlined lambda binds `let j: BigInt = { … }.reply_one();`, a `Value`
(E0308). The private call's reply isn't converted to the param's type. Through a typed local
(`k Integer = h(n)`, then `f(k)`) it builds. js and erlang run it.
Met in `a-bind-evaluates-to-its-left-hand-side`.
