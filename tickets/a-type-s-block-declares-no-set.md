---
created: 2026-11-28
---
# A type's block should declare no `set`

Today: a type's block may declare `self set = (v T) -> …` or `(current, v T) -> …`, and
`x <- v` into a cell of the type, `v` of another type, goes through the matching set
(`a-cell-of-a-view-type-takes-writes-through-self-set`; tests in
`__tests__/types/type_namespaces.test.js`, "a cell of a view type takes writes through self set").

First of three in the queue: then `an-as-clause-is-written-without-self` (spelling) and
`an-as-clause-destructures-the-type-s-construction` (what `as` takes). Doing this first leaves
the other two only `as` to change.

Want: no `set` in a type's block. Decision (2026-11-28): writing a cell belongs to the
actorization, not to the type. What a type-level `set` did:

- **An overwrite with a value of the type** is an ordinary cell write; the type declares nothing.
- **An overwrite from another type** is written at the write, through a constructor overload in the
  namespace: `ls <- Lines.from(list)`, as `Ticket.from` is overloaded on what it's built from
  (`notes/type-namespaces-2026-11-25.md`).
- **A partial write that keeps the rest** is a type-returning entry, reached on a cell with the
  automatic `!`: `with_body = (doc Markdown, body Text) -> Markdown`, then `md.with_body!(text)`
  (`notes/type-namespaces-settled-2026-11-27.md`, "Calls on a cell of the type").

So:
- `set` and `self set` in a type's block fail as ordinary parse errors, with no detector. Keep a
  test that they error.
- `x <- v` into a cell of a type, `v` of another type, is a compile error, as any mistyped write.
  Decision (2026-11-28): no write is type-checked at compile time yet, so that check is its own
  ticket, `a-cell-write-is-type-checked-like-a-bind`; not here.
- Decision (2026-11-28): an overloaded entry (`from = …`, `from << …`) doesn't compile in a
  type's block yet; that is `an-entry-of-a-type-s-block-is-overloaded-with-append`. Here the
  overwrite is tested through a one-clause entry.
- The set tests in `type_namespaces.test.js` go, and the code behind them (`src/parser.js`,
  `src/type_namespaces.js`, each target).
- Every target.

Out of scope: derived element writes on a presentation (`lines[3] <- "x"`), which would pair an
`as` with a `from` on the cell. A question for the actorization, a ticket of its own if wanted.

**Done (2026-11-28):** `self set` is gone from the parser and `src/type_namespaces.js`, with its
tests and its section in `__tests__/types/index.md`. `set = …` and `self set = …` in a type's
block fail as ordinary parse errors (an actor's own `set =` is unchanged). A cell is overwritten
from another type through an entry that builds the type (`i <- Item.from("abcd")`). Kept from the
set ticket: a destructure of a known type types its items; rust's list destructure copies a named
list. Tests in `__tests__/types/type_namespaces.test.js`.
