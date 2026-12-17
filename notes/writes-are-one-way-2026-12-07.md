# A write is one-way; `<--` waits — 2026-12-07

Supersedes, in `what-a-bind-evaluates-to-2026-12-06.md`, the example line `(c <- n)...`. Its
"Not a writer" bullet and the rule in `return-types-in-the-header-2026-11-25.md` stand: a `!`
function with no declared type returns `self`. In `granted-entries-2026-12-01.md`, it supersedes "`x <- v` sends `$set` and waits for its ack" and
"A write waits for its ack at an entry". It settles the spelling `design-a-fire-and-forget-write-to-an-entry`
asked for. From tickets `questioning-c-n` and `design-a-fire-and-forget-write-to-an-entry`
(the user, 2026-12-07).

## Decision

- **`c <- n` is one-way.** It sends the write and goes on: the backwards arrow means "off you go",
  not "put this here". That is what justifies the arrow's unusual shape.
- **`c <-- n` writes and waits** for the receiver's ack. `c <| f` and `c <|| f` are the same pair
  for an update.
- **A write's value comes with its ack,** as a call's reply does. So using the value waits too:
  `_ = c <- n` waits (`_` is the discard, as in `x, _ = ...p`), as does a write passed as an
  argument.
- **A write as a function's tail.** In a `!` function with no declared type, or declared
  `: self`, the tail is not a value position: a final `c <- n` is a one-way statement and the
  function returns `self`. With any other declared type the tail is the reply: a final `c <- n`
  waits and replies `c`, coerced to the declared type (the user, 2026-12-07). Under `: Integer`
  that is c's value, read once the write is acked; under `: &Integer` (not yet written anywhere)
  it would be the cell's address. The header says it, so nothing is hidden.
- **`(c <- n)` as a statement is a compile error: an unused value.** Parens build a value (a
  one-element tuple is its element), and building one from a write needs the write's value, so
  it would wait. Waiting by parens alone is too easy to miss, and a value built and dropped is
  an error anyway. As the last line of a replying body it is the reply, so it's allowed there and
  waits. In a body with no reply (silent, or a `!` function returning `self`) it is the same
  error; for an untyped `!` function, the existing "returns self, so a final value is
  discarded" error.
- **Any value nothing uses is a compile error,** not only a write in parens (the user,
  2026-12-07): a literal, a name, a function written out (`{ c <- n }`, which nothing runs),
  arithmetic, a type's construction, a parenthesised value, standing as a line that isn't the
  reply. That is before a body's last line, anywhere in a silent function or an actor's own
  block, and as a branch's value of an `if` standing as a statement. It was a warning
  (src/unused_values.js). A call is a statement there, run for its effect; one whose value is
  discarded and that writes nothing is refused in src/effects.js.
- **Every `<-` that sends works this way:** another actor's cell, an entry (`c[k] <- v`), a granted
  ref (`x <- v`). The actor's own cells are handled at once (`cells-as-actors-ordering-2026-11-11.md`,
  rule 2), so `<-` and `<--` behave the same on them. `<--` is allowed there, so code doesn't
  change when a cell moves to another actor.
- **`...` belongs to call syntax.** It follows a call (`f(x)...`, `sub(subject, fn)...`) or a
  name (`fire...`, `sub... subject`), and doesn't reach into a parenthesised expression. `c <- n...`
  is the write of a silent call's value, which has none: an ordinary error. `(c <- n)...` is an
  error too: the parens put the write in value position, so it is sent and its ack awaited,
  and `...` after a value has no call to silence. So for any grouping (`(f(x))...`); the only
  parens `...` follows are a call's own.

| | Waits | Doesn't wait |
|---|---|---|
| Call | `f(x)` | `f(x)...` |
| Write | `c <-- n`, `_ = c <- n`, a write as a typed function's tail | `c <- n` |
| Update | `c <|| f`, `_ = c <| f` | `c <| f` |

- **The wire** (the user, 2026-12-07). `<-` sends `$set.` and `<|` sends `$update.`: one-way, with
  no reply, as `$sub.` and a silent `f.` are. `<--` sends `$set` and `<||` sends `$update`, and
  each replies with the target's address, not its content. So for every target: another actor's
  cell, an entry (`c:[k]`), a granted ref.
  - Refined (the user, 2026-12-17): `$set` replies with the address when the request came with
    an `id`.

## Reasons

- A write that waits by default made the silent form need its own spelling. Every candidate
  either added a new rule (`(c <- n)...`, where `...` would reach into the parens) or was taken
  (`c <- n...`, a silent call of `n`).
- `<->` was rejected: it doesn't say which way the value goes.
- `<--` lexes today as `<-` followed by a minus, so `c <-- n` means `c <- -n`. The lexer is to take
  `<--` whole, and `c <- -n`, with the space, keeps negating. `c <--1` read as a negation was
  never a spelling to keep.

## Open

- **A refused one-way write:** a wrong type, a revoked grant, a dead remote. Nothing waits to hear.
- **Order across actors.** After `c <- n` (`c` on actor A), a message to B that makes B read `c`
  can reach A before the write. `<--` is the author's tool for that case. A runtime fence (collect
  outstanding acks before the next send to another actor, or the reply) could make `<-` safe
  there without changing its meaning.
- `{ c <- n }...`, a silent call of a lambda literal, which would detach a whole block, is not
  settled.
