---
created: 2026-12-14
---
# Name the request's sender in Brevity

`change-opre-from-to-fr` renamed the wire key to `fr` and kept Brevity's name: a function's second
group binds the sender as `(:from)` or `(from: name)`, reading the message's `fr`
(notes/opre-fr-key-2026-12-14.md).

Decide whether the group's name follows the key (`(:fr)`), or stays a word. The group binds
"fields of the function's request", so a name unlike the key is the one place that reading
breaks.

## Decision

`(:fr)` (the user, 2026-12-15): the group follows the key. Done on `change-opre-from-to-fr`'s
branch, with the key's rename.

## Done

By e9d0d8c2 ("A message names its sender fr"): a function's request group binds the sender,
`()(:fr)` and `()(fr: f)`. Covered by `__tests__/functions/request_from.test.js`. Closed
2026-12-15 on that test.
