---
created: 2026-12-21
---
# Fix: a second `$sub` of one id, `to` and sender by a `use` name orphans the first

Follow-up of `a-sub-to-a-use-name-relays-only-its-first-reply` (its review, 2026-12-21).

Problem: on that branch, every target:

```
{ id: 'a', op: '$sub', to: ':Svc:n', fr: 'c' }   out as id '1'
{ id: 'a', op: '$sub', to: ':Svc:n', fr: 'c' }   out as id '2'
{ id: 'a', op: '$unsub', to: ':Svc:n', fr: 'c' } ends '2' only
{ id: '1', re: 7, … }                             back as { id: 'a', re: 7, to: 'c' }, no fr, for ever
```

The relay keeps its open subscriptions by caller, id and `to`; the second overwrites the first's
key, and the first relays on with no key to end it.

Expect: no relay is left that nothing can end. How a repeated `$sub` is answered is not decided.

Decide: a second `$sub` of the same id, `to` and sender closes the earlier relay (its `$unsub`
sent, it forgotten), is refused, or both stay open and one `$unsub` ends both. It's the wire's
rule, not the relay's alone: what a direct `$sub` repeated under one id does on each target is
the place to start. Then on every target, a test beside `__tests__/cam/use_names.test.js`.
