---
created: 2026-12-07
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

## Blocked

Two questions the note leaves open (its "Open: the wire op for each"; and its typed-tail rule):

1. **How a waiting write gets its ack on the wire.** Today: a cell's `$set` posts no reply on js
   (`re` undefined), erlang's outer `$set` replies and waits (`outer_self_send(…, false)`), rust's
   runs in place; an entry's `set […]` replies. Options:
   - (a) `$set` / `$update` reply with an ack (`re: []`), and `$set.` / `$update.` are the one-way
     forms, as `$sub` / `$sub.` and a silent `f.` are. **Leaning.** One-way `<-` sends `$set.`;
     `<--` sends `$set` and awaits.
   - (b) `$set` stays one-way, and a waiting write sends `$set` then a `$get` and waits for that
     (ordered delivery makes it the ack). No wire change, but an extra read, and it doesn't fit
     an entry (`set […]` already replies).
2. **What a typed function's tail write replies.** The note: under `: Integer` a final `c <- n`
   is a type error, the declared type must "take the address". But `&c` as an expression resolves
   to c's value (`(a <- 4) + 1` is 5), and no return type is written `: &Integer` anywhere in the
   tests. Leaning: the reply is c's value read after the ack, typed as the cell's type (so
   `: Integer` is fine for an Integer cell), unless you mean an address type here; then which
   spelling (`: &Integer`?).

Done on `t/writes-are-one-way-and-waits-to-waits`: the lexer takes `<--` / `<||` whole (`waits` on
the SET/UPDATE token; `c <- -n` still negates), and every parser write site carries `waits` onto
SetStatement / ActorSetStatement / ActorFieldSet / BaseSet / SetExpr and chain links.

Next: a used write's value marks it waiting (settleWrites `hoist`), except the untyped/`: self`
writer tail (`fromTailWrite`); codegen per write kind: own cell (no change), OuterSet (js send+await
or fire; erlang `Silent` = not waits; rust in place), entry/grant `set_at__!` (`launched` unless
waits), pointer ActorSetStatement / remote `$set`; `(c <- n)` as a statement is an unused-value
error (shared with `a-bare-lambda-mid-body-is-accepted-and-dropped`); tests; LANGUAGE_OVERVIEW /
FEATURES.
