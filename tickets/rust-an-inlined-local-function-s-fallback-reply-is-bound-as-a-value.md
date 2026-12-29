---
created: 2026-12-24
---
# Fix: Rust: an inlined local function's fallback reply is bound as a `Value`, and doesn't build

Problem: a local function whose reply is a fallback (`??`), its call bound to a typed name, doesn't
build on rust (`expected BigInt, found Value`); js and erlang reply. The same fallback bound
directly builds.

```brevity
@inCall = {
  c *Integer = 1
  g = () -> List.last([c]) ?? 0
  r Integer = g()
  return r
}
```

`main` f74163ecc: rust's inlined call (`fnDefs`) generates the fallback as a `Value` and binds it
`let r__1: BigInt = ({ let _l = bv_list_last(…); if matches!(&_l, Value::Null) { … } else { _l } })`.
`r Integer = List.last([c]) ?? 0`, with no function, replies `1`.

Expect: it builds and replies `1` through the function too.

Found probing `a-closure-construction-is-one-node`.

## Work

- The inlined call's reply converted to the bind's type, as the direct bind's is.
- A runtime test on every target.

## Closed (2026-12-29)

Merged into `rust-a-local-function-s-reply-is-lost-or-doesn-t-build`.
