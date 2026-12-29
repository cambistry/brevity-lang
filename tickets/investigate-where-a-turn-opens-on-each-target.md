---
created: 2026-12-05
---
# Investigate: where a turn opens, on each target

Design context: `notes/open-turns-in-practice-2026-12-05.md`.

Today: turns are open (T2) until T3 (`notes/cells-as-actors-ordering-2026-11-11.md`), and the bv
board met at least five bugs from messages handled mid-turn. The source shows a wait only at a call
to another actor; on js the compiled code has waited at more points than that.

Expect: not decided; this ticket only reports.

Find, on js, erlang and rust, every point inside a handler where another message can be handled
before the handler goes on, and which of them the source shows. Candidates:

- a call of the actor's own function (`#selfSend` on js; after `js-calls-a-local-function-directly`,
  does a direct call still await?);
- a lambda given to `List.map` / `filter` / `reduce` / `over`, per element;
- a type's function on a value (`Lines.slugs(l)`);
- a statement `if` (`js-wraps-a-statement-if-in-an-async-function`), a bound `if`, `repeat`;
- a cell read or write of the actor's own, a Dir/File entry read;
- erlang's and rust's wire waits, and anything else that calls `receive`.

For each: a minimal program and test that shows whether another message gets in there, on each
target (a handler that reads a cell, does the step, reads the cell again, with a second message
writing the cell queued meanwhile).

Report: a table of step × target (opens / doesn't), in the note, and what it would take for
only a send to another actor to open a turn on every target. No change to the turn rule here:
that's for the user to decide from the findings.
