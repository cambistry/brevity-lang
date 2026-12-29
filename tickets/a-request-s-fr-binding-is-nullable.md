---
created: 2026-12-19
---

## Superseded

By `notes/addresses-are-rooted-at-the-file-2026-12-19.md` (2026-12-19): the file's body sends `fr: ":"`, so `(:fr)` is never empty. For Won't Do, the user's call.
# A request's `(:fr)` binding should be nullable

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, Open.

Today: a request from a file's body (the root) carries no `fr`
(`an-in-file-request-s-fr-is-rooted-at-the-file`), so `(:fr)` (`receiving-from-2026-11-30.md`) can
be null, yet it binds `Text` (`__tests__/functions/request_from.test.js`).

Expect: nullable, not to settle now (the user, 2026-12-19).

Decide: its type in the second param group, and what a handler reading it must check.
