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

## Done

Commit 5cde69c79 on `t/fix-rust-a-writer-forwarding-an-instance-s-self-errors`.

- **Cause:** a child's self-return reaches its parent as the instance's handle, `Value::Actor("c/1", …)` (`child_c_dispatch_at`: "in our frame, it is this handle"). `BvObject::pack` (src/codegen/rust/types.js) took an untagged `Actor` as one value only when it was the bare `#<:>`, so the handle packed to none, and `one_as` failed.
- **Fix:** `BvObject::pack` takes any `Value::Actor`, an untagged held actor, as its one value.
- **Tests:** `functions/bang.test.js`'s runtime script gains `Tick`, `tick = Tick()` and `@viaTick!`, which replies `#<:~Tick:1>`, `:~Tick` (every target).

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `@viaC!`, main | `#<:~C:1>` | same | "got 0 values for 1" |
| `@viaC!`; bound, called twice more, then read, branch | `#<:~C:1>`; 3 | same | same |
| `functions/bang`, 4 targets; rust project | 556, 5137 passed, shuffled | | |
