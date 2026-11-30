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

## Done (2026-11-29)

- Each actor records a request's `to` as it arrives (by sender and id; kept for a `$sub`), and
  the reply with that id goes out `from` it: js `#_replyFrom` / `#_withReplyFrom` around the
  binding (`src/codegen/javascript/classes.js`); erlang `bv_note_reply_from_` at dispatch and
  `bv_reply_from_` on every write, and `bv_forward_` for an instance's reply; rust
  `Binding::note_reply_from` / `send`. A parent's translation of an instance's reply is
  unchanged, so `:count` inside `Q` leaves as `:Q:count`.
- A request with no `to`, or `to: ':'`, gets a reply with no `from`, as before. Harness `test:`
  messages are from inside and unchanged.
- ~255 test expectations gained or lengthened their `from` (`$new` to `:Box` answers
  `from: ':Box'`, `$get` to `:Q:count` `from: ':Q:count'`). New:
  `__tests__/cam/reply_from.test.js` (every target).
- Left for `subscription-updates-name-their-sender`: erlang's missing update for a direct `$sub`
  to a class block's cell, and tightening that test's `objectContaining`.
