---
created: 2026-12-31
branch: t/fix-a-local-writer-replied-as-a-value-goes-out-with-no-address-on-js-and-erlang
---
# Fix: a local writer replied as a value goes out with no address on js and erlang

From the review of `a-local-named-function-s-type-settles-its-writes` (2026-12-31). On `main` (748ed2e87)
and `t/every-name-and-call-has-its-type-the-rest` alike.

Problem: a handler's local function that writes the body's cell, replied by reference.

```brevity
@local = (k Integer) -> {
  g = (x Integer) -> x + k
  return &g
}
@localW! = {
  m *Integer = 0
  g! = () -> { m <- 1 }
  return &g!
}
```

```
→ { id: '1', op: { local: 2 }, ty: 'Integer', fr: 'c' }
← { id: '1', re: '#<:local:g:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' }   every target, right
→ { id: '2', op: 'localW!', fr: 'c' }
js      ← { id: '2', ty: ['%f', { re: ['Actor'], writes: true }], to: 'c' }                 no re
erlang  ← { id: '2', re: null, ty: ['%f', { re: ['Actor'], writes: true }], to: 'c' }
rust    ← { id: '2', re: '#<:localW!:g!>', ty: ['%f', { re: ['Actor'], writes: true }], to: 'c' }
```

Expect: `re: '#<:localW!:g!>'` on every target, as rust replies.

Tests: a runtime test, every target, in `__tests__/functions/function_value_writes.test.js`.
