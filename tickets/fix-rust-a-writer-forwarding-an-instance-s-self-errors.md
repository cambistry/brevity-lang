---
created: 2026-12-30
branch: t/fix-rust-a-writer-forwarding-an-instance-s-self-errors
---
# Fix: rust: a writer forwarding an instance's self errors

From the review of `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails` (2026-12-30), beside its Expect
2: that fix (`BvObject::pack`, src/codegen/rust/types.js) takes the file's own self (`#<:>`) only. On `main`
(748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
C = () -> *{
  m *Integer = 0
  @inc! = {
    m <- m + 1
    return self
  }
}
c = C()
@viaC! = { return c.inc!() }
```

```
→ { id: '5', op: 'viaC!', fr: 'c' }
js      ← { id: '5', re: '#<:~C:1>', ty: ':~C', to: 'c' }
erlang  ← { id: '5', re: '#<:~C:1>', ty: ':~C', to: 'c' }
rust    ← { id: '5', ex: { 'viaC!': "'r': the destructure got 0 values for 1" }, to: 'c' }
```

Expect: rust replies `re: '#<:~C:1>', ty: ':~C'`, as js and erlang do.

Tests: a runtime test, every target, beside `functions/bang.test.js`'s "another writer's self, forwarded, is
self".
