---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/commit/b316f0fe
---
# Erlang and rust: a call on an instance a function replies goes to `null`

Found on `inference-types-actor-and-anything-replies`. On `main` too.

```brevity
Counter = *(n Integer) -> {
  @get = () -> value: n
}
mk = () -> Counter(10)
either = (big Boolean) -> if (big) Counter(100) else Counter(1)
@plain = {
  c = mk()
  :value Integer = c.get()
  return :value
}
@fn = {
  c = either(false)
  :value Integer = c.get()
  return :value
}
```

js replies `re: [{ value: 10 }]` (`@plain`) and `re: [{ value: 1 }]` (`@fn`). Erlang and rust
post the call out instead, `{ id: '1', op: 'get', from: ':plain', to: null }`: the instance the
function replies isn't the address the bind holds. Not flattening (`BREVITY_FLATTEN=off` is the
same). A construction bound in the handler itself (`c = Counter(0)`) works on every target.

Tests: the cases above on every target, and a function replying an instance on each path, itself
on one (`deeper = (k Integer) -> if (k == 0) Counter(10) else deeper(k - 1)`), beside the compile
tests in `__tests__/functions/reply_untyped_names.test.js` ("a bind of a call replying an actor").

## Settled by `infer-type-types-actor-function-and-anything-values` (2026-12-08)

Its cases pass on js, erlang and rust on that branch (`__tests__/types/value_types.test.js`):
`c = mk()`, an `if` replying one, a function that calls itself. Nothing left here once it lands.

## Done

Landed with `infer-type-types-actor-function-and-anything-values` (b316f0fe): its cases pass on
js, erlang, rust and browser in `__tests__/types/value_types.test.js` (`c = mk()`, an `if` replying
one, a function that calls itself, `mk().get()`). Nothing built here.
