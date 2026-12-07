---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/writes-are-one-way-and-waits-to-waits
---
# (c <- n) is a value expression (waits)

## Covered by `writes-are-one-way-and-waits-to-waits` (2026-12-07)

This ticket is that one's `(c <- n)` bullet, folded into it, as the user decided. Its branch
builds both halves on js, erlang and rust, tested in `__tests__/operators/write_waits.test.js`:

- `(c <- n)` on a line of its own mid-body is a compile error, an unused value.
- As a replying body's last line (`@last! = (n Integer) : Integer -> { …; (total <- m) }`) it is
  the reply, and waits for the write to land.

Nothing of its own to land: it is done when that one lands.
