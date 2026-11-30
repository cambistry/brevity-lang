---
created: 2026-11-29
---
# Design: a reply's `from` names the member it came from

A subscription's messages name the cell subscribed to (`from: ':Q:count'`,
`notes/subscription-from-names-the-cell-2026-11-29.md`). Other replies name only the actor:
`$get` to `:Q:count` answers `from: ':Q'`.

Decide whether every reply names the member it came from (a cell for `$get`/`$set`, a function
for a call), as the subscription does, and how that sits with
`notes/from-names-calling-scope-2026-11-14.md` (`from` on a call naming its calling scope).
