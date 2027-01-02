---
created: 2026-12-31
after: a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes
---
# Fix: a subscription to an instance's closure is unhandled

From the review of `a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes`
(2026-12-31), which replays a file closure's subscription. On `main` (748ed2e87) and
`t/a-subscription-and-a-relay-reach-their-subscriber` alike, js, erlang and rust. A call at an
instance's function-value address is `a-function-an-actor-in-the-file-hands-out-can-t-be-called-back`'s;
a `$sub` there is this one.

Problem:

```brevity
K = () -> *{
  d *Integer = 10
  @mk = (n Integer) -> {
    g = () -> n + d
    return &g
  }
  @set! = (v Integer) -> { d <- v }
}
k = K()
@kmk = (n Integer) -> k.mk(n)
@kset! = (v Integer) -> { k.set!(v) }
```

```
→ { id: '3', op: { kmk: 3 }, ty: 'Integer', fr: 'c' }
← { id: '3', re: '#<:~K:1:mk:g:1>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' }
→ { id: 's3', op: '$sub', to: ':~K:1:mk:g:1', fr: 'c' }
js, erlang  ← { id: 's3', ex: { '1': 'unhandled' }, fr: ':~K:1:mk:g:1', to: 'c' }
rust        ← { id: 's3', ex: { '$sub': 'unhandled' }, fr: ':~K:1:mk:g:1', to: 'c' }
```

Expect: the `$sub` answers `13`, and after `kset!(20)` a replay `{ id: 's3', re: 23, ty: 'Integer',
fr: ':~K:1:mk:g:1', to: 'c' }` comes, on every target, as a file closure's does
(`local_closure_subscribe.test.js`).

Tests: a runtime test, every target, beside `__tests__/functions/local_closure_subscribe.test.js`.

## Waits on

- `a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes` (Accepted, not landed): the file closure's replay this one extends to an instance's.
- `a-function-an-actor-in-the-file-hands-out-can-t-be-called-back` (in Review): routing to an instance's function-value address (`:~K:1:mk:g:1`), which a `$sub` there needs too.
