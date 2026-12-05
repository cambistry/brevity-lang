---
created: 2026-05-13
---
# `unhandled`: a clause should be able to decline with `return unhandled`

Today: `unhandled` is the reply when nothing answers a message. Per notes/clause-lists-2026-11-25.md, clauses are tried in order and no match is `unhandled`. A declining guard is not implemented: no lexer, parser or test support.

Want: a guard in a function body hands the message to the next clause; when the last clause declines, the caller gets `unhandled`.

- Only before any effect (a write, a send, a `!` call): a compile error after one. A transaction that rolls back could lift this later (see the transactions tickets).
- Applies to overload clauses and clause lists alike.

Decide the name: something from pattern-matching vocabulary, if it reads better as a return than `unhandled` (`pass`, `decline`, `no match`…). The wire reply may keep its own name.

Related: `misapplication-of-the-unhandled-exception-to-addressing` (whether a missing actor gets the same reply as a missing method).

## Blocked

Waits on the user's decisions (2026-12-04). What exists: overloads dispatch by arity and type on
each target; a value-matching clause (`values-in-params-for-overloads`) is folded by the parser into
the next clause of its shape, as one `if` (`src/value_clauses.js`), and one with no such clause
fails as unhandled (`NoMatch`). Clause lists compile to one `if` chain ending in `NoMatch`.

1. **The name.** `return unhandled` (the wire's name and `notes/clause-lists-2026-11-25.md`'s), or a
   pattern-matching word: `pass`, `decline`, `no match`. Leaning: `unhandled`: one name in source
   and on the wire, and it says what the caller gets when no clause takes it.
2. **Where a declining clause goes on.** (a) To the next clause that takes the same call, folded
   as value clauses are: no target changes, and a clause of another shape is never tried; or (b)
   to the next clause in each target's dispatch, any shape that takes the args. Leaning: (a) now,
   as value clauses do; (b) if a case needs a clause of another shape.
3. **Effects before it** stay a compile error, as the ticket says (a write, a send, a `!` call):
   the check is a walk of the statements before each `return unhandled`. Leaning: as written.
4. **In a clause list**, `return unhandled` in a clause's block goes on to the next clause, as a
   failed head does. Leaning: yes.

Done: nothing; no worktree. Next: with the answers here, the form in the parser, the fold (or the
dispatch), the effects check, tests on js, erlang and rust.

1. Literally: `return unhandled`. Implicit tail return makes no sense, since that would be a function 
   that does nothing.
2. (b), IMO, if I am understanding correctly. It's a pattern-matching sequence. Same target, but
   try to match whatever comes next in the overload
3. Yes
4. Sounds right.

If this clarifies anything: the idea is that an entire responder might not match and return
unhandled, but another responder might be chained that could catch the passthrough. The same
pattern at a higher level. 
