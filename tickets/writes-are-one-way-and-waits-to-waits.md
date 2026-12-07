---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/writes-are-one-way-and-waits-to-waits
---
# `<-` is one-way; `<--` and `<||` wait

Build `notes/writes-are-one-way-2026-12-07.md` (from `questioning-c-n`):

- The lexer takes `<--` and `<||` whole; `c <- -n` (with the space) still negates: test it.
- `c <- v` and `c <| f` to another actor's cell, an entry or a granted ref send without waiting;
  `<--` / `<||` send and wait for the ack. On the actor's own cells both behave as `<-` does today.
- A write's value (`&c`) comes with its ack: a write whose value is used (`_ = c <- n`, a replying
  body's last line) waits.
- A write as the tail of a function with a declared type other than `: self` is its reply and
  waits; the type must take the address. `settleTail` (`src/writer_body.js`) turns every final
  write into a statement today; only the untyped and `: self` cases keep that.
- `c <- n...` stays an error (a silent call has no value).
- `(c <- n)` as a statement is a compile error, an unused value; as a replying body's last line it
  is the reply and waits. The unused-value error is shared with
  `a-bare-lambda-mid-body-is-accepted-and-dropped`.
- The wire ops: a cell's `$set` has no reply today, an entry's `set […]` replies; each needs a
  replying and a non-replying form.
- Update `LANGUAGE_OVERVIEW.md` / `LANGUAGE_FEATURES.md`.

## Decisions (the user, 2026-12-07)

1. **The wire.** `<-` sends `$set.` (`<|`, `$update.`): one-way, no reply. `<--` sends `$set`
   (`<||`, `$update`), which replies with the target's address, not its content.
2. **A typed function's tail write** replies `c`, coerced to the return type. Under `: Integer`
   that is c's value, so the reply reads it (a `$get` after the ack). Under `: &Integer` (not
   written anywhere yet) it would be the cell's address. Untyped or `: self`: a one-way
   statement, the function returns self.
