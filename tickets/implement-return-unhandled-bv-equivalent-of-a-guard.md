---
created: 2026-05-13
commit: https://github.com/cambistry/brevity-lang/commit/dd00d9415909b72193b3a0d3eecc50eba13c0893
---
# `unhandled`: a clause should be able to decline with `return unhandled`

Today: `unhandled` is the reply when nothing answers a message. Per notes/clause-lists-2026-11-25.md, clauses are tried in order and no match is `unhandled`. A declining guard is not implemented: no lexer, parser or test support.

Want: a guard in a function body hands the message to the next clause; when the last clause declines, the caller gets `unhandled`.

- Only before any effect (a write, a send, a `!` call): a compile error after one. A transaction that rolls back could lift this later (see the transactions tickets).
- Applies to overload clauses and clause lists alike.

Decide the name: something from pattern-matching vocabulary, if it reads better as a return than `unhandled` (`pass`, `decline`, `no match`…). The wire reply may keep its own name.

Related: `misapplication-of-the-unhandled-exception-to-addressing` (whether a missing actor gets the same reply as a missing method).

## Decisions (2026-12-04)

What exists: overloads dispatch by arity and type on each target; a value-matching clause is
folded by the parser into the next clause of its shape, as one `if` (`src/value_clauses.js`), and
one with no such clause fails as unhandled (`NoMatch`). Clause lists compile to one `if` chain
ending in `NoMatch`.

1. **The name:** literally `return unhandled`, the wire's name too. Never an implicit tail value
   (a function that does nothing).
2. **Where a declining clause goes on:** to the next clause in the overload's dispatch, of any
   shape that takes the args: a pattern-matching sequence on one target. Not only the next
   clause of the same shape.
3. **Effects before it** are a compile error (a write, a send, a `!` call): a walk of the
   statements before each `return unhandled`.
4. **In a clause list,** `return unhandled` in a clause's block goes on to the next clause, as a
   failed head does.

The idea, one level up: a whole responder may not match and reply `unhandled`, and another
responder chained after it can catch the passthrough. The same pattern at a higher level.

Next: the form in the parser; dispatch that goes on past a declining clause on each target; the
effects check; tests on js, erlang and rust.
