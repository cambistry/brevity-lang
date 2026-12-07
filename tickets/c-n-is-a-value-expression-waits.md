---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/commit/00b397a0478730811279e164dd8d8138f0ad51a6
---
# (c <- n) is a value expression (waits)

## Covered by `writes-are-one-way-and-waits-to-waits` (2026-12-07)

This ticket is that one's `(c <- n)` bullet, folded into it, as the user decided. Its branch
builds both halves on js, erlang and rust, tested in `__tests__/operators/write_waits.test.js`:

- `(c <- n)` on a line of its own mid-body is a compile error, an unused value.
- As a replying body's last line (`@last! = (n Integer) : Integer -> { …; (total <- m) }`) it is
  the reply, and waits for the write to land.

Nothing of its own to land: that one landed as 00b397a0, with both halves and their tests.
