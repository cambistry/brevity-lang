---
created: 2027-01-02
after: fix-rust-a-writer-forwarding-an-instance-s-self-errors
---
# Fix: a writer lambda forwarding an instance's writer's self replies the file's self
Follow-up of `fix-rust-a-writer-forwarding-an-instance-s-self-errors` (review, 2027-01-02).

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
@lam! = {
  f! = () -> c.inc!()
  return f!()
}
```
```
→ { id: '1', op: 'lam!', fr: 'c' }
← js, erlang: { id: '1', re: '#<:>', ty: '*', to: 'c' }
← rust:       { id: '1', ex: { 'lam!': 'error' }, to: 'c' }
```
A lambda that isn't a writer (`f = () -> c.me()`), and `c.inc!()` forwarded directly, reply the instance.

Expect: `{ id: '1', re: '#<:~C:1>', ty: ':~C', to: 'c' }` on every target, with a runtime test.

## Waits on

`fix-rust-a-writer-forwarding-an-instance-s-self-errors` (Accepted, not landed, 2027-01-02): this is its follow-up, and its fix builds on that branch's. Started once it lands.
