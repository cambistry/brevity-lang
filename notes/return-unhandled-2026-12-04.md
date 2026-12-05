# `return unhandled`: a clause declines (2026-12-04)

Builds on notes/clause-lists-2026-11-25.md (no match is `unhandled`) and
notes/values-in-params-2026-12-04.md (value-matching clauses).

## Decision

- **The form** is literally `return unhandled`, the wire's name for a call nothing answers.
  Never an implicit tail value: a clause whose value is "unhandled" does nothing.
- **Where it goes on:** to the next clause of the overload that takes the args, of any
  shape: a pattern-matching sequence on one target. When none does, the call is unhandled
  (`ex: { op: 'unhandled' }`).
- **Before any effect.** A write, a send or a `!` call before it is a compile error. A
  transaction that rolls back could lift this.
- **In a clause list**, it goes on to the clauses after it, as a failed head does.
- The same pattern one level up: a whole responder may not match and reply `unhandled`, and
  a responder chained after it can take the passthrough.

## How it compiles

Nothing before a decline has an effect, so the clauses after it can run in its place, in
the same handler, with no target dispatch changes (src/declines.js). The decline is a
chain of the later clauses, each inlined behind its test and renamed to the declining
clause's params, ending in `NoMatch`. A later clause takes the args when they pair by
place and key (a param with no arg takes its default) and the declining clause's types
are among its own; it is passed over when none are. A value-matching clause is tested by
its value. A clause list's decline is the rest of its chain, as a value
(src/clause_lists.js).

## Open

- A later clause that takes some of the declining clause's types but not all (`Integer |
  Text` declining to `Integer`) is refused: Brevity has no runtime test of a value's type
  to try it by. Likewise an untyped declining param before a typed later clause, and rest
  params.
- In a clause list, the decline is a statement of the clause's block, or alone in an `if`
  there, since the block is a value.
