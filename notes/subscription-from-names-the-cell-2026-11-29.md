# A subscription's messages name the cell subscribed to — 2026-11-29

Decided (the user). Related, undecided: `from-names-calling-scope-2026-11-14.md` (`from` on a call
naming the innermost addressable scope that makes it).

## The rule

Every message of a subscription carries `from`, the first value and every update, and `from` is
the address subscribed to, the cell included:

```js
{ id: '2', op: '$sub', to: ':Q:count', from: 'c' }
{ id: '2', re: [3], ty: ['Integer'], to: 'c', from: ':Q:count' }   // first value
{ id: '2', re: [5], ty: ['Integer'], to: 'c', from: ':Q:count' }   // an update
```

`:Q:count` is inherited from `P`'s block, which holds it; the messages still name `:Q:count`,
the address the subscriber used.

## Why

An update is another message on the subscription's `id`. A subscriber watching several cells, or
one cell through several addresses, tells them apart by `from`, so every message says it, not
only the first.

## Open

- Whether every reply names the member it came from (`$get` of `:Q:count` answering
  `from: ':Q:count'`, not `:Q`). Not decided: replies other than a subscription's keep naming
  the actor.
