---
created: 2026-12-29
children: a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes, a-relayed-request-s-reply-is-held-while-the-file-waits-on-its-own-call
---
# A subscription and a relay should reach their subscriber

Today: a subscription to a local closure isn't replayed when a cell it reads changes, a relayed reply is held while the file waits on its own call, and a second `$sub` of one id orphans the first.

Expect: every subscription is replayed and every relayed reply arrives, on every target.

## Order

- `a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes`
- `a-relayed-request-s-reply-is-held-while-the-file-waits-on-its-own-call`

`a-second-sub-of-one-id-to-and-sender-by-a-use-name-orphans-the-first` merged into `a-relayed-request-s-reply-is-held-while-the-file-waits-on-its-own-call` (2026-12-29).
