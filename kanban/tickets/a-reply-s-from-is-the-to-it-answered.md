---
created: 2026-11-29
---
# A reply's `from` is the `to` it answered

Spec: `notes/from-names-the-sending-scope-2026-11-29.md`, "Replies". Part 1 of
`spec-change-from-names-the-calling-scope-won-t-do`.

Today a reply from a class instance or block names the actor (`$get` to `:Q:count` answers
`from: ':Q'`), and a file actor's replies carry no `from`. Want: every reply (re and ex, a
subscription's updates included) carries `from` equal to the request's `to`, on js, rust and
erlang: `from: ':Q:count'`, and `$new` to `:Class` answers `from: ':Class'`. A request with no
`to` gets a reply with none.

Includes `subscription-updates-name-their-sender`'s `from` (do that ticket first or with this).
