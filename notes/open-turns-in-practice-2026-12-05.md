# Open turns in practice — 2026-12-05

An observation, not a decision. Builds on `cells-as-actors-ordering-2026-11-11.md`: turns are
open (T2) until T3 is taken up with Plover's transaction context. That note weighs T2 in the
abstract ("`n <- n + 1` around one [await] isn't atomic"). The bv board, the first program of
any size, shows what T2 costs in practice.

## What happened

At least five bugs, met building the board, were one handler's state changed by another
message handled while the first waited:

- **A lambda's captures** (`a-lambda-s-captures-are-shared-by-overlapping-calls`): held where
  every call of the function shares them; a second call, admitted while the first waited,
  overwrote them.
- **A model read twice** (`fix-a-list-map-lambda-reading-captured-lists-gives-null`): `relist!`
  read the cell `all` for the slugs, then again for the tickets; a ticket's change landed
  between, and an index found in one missed the other.
- **Overlapping changes to one model** (`fix-can-t-move-a-ticket-from-review-to-done`,
  `fix-the-bv-board-holds-a-ticket-twice-when-files-change-while-it-lists`): each change read a
  cell, waited, and wrote it back, losing the other's write.
- **Overlapping syncs**: a poll's fetch and rebase could run beside a sync's commit and push in
  one repository.

Each was fixed where it was met: one in the compiler (a capture snapshot per call), the rest in
the program, by hand.

## The idioms the program grew

Each is a turn boundary written by hand, and each is easy to get subtly wrong:

- **Read after the wait.** Wait on everything first, then read and write the cell with nothing
  awaited between (`keep!`, `kanban/bv/model/lists.bv`).
- **The last started wins.** A run counter; a run that finds a later one started drops its
  result (`arrange!`, `kanban/bv/model/board.bv`).
- **A running flag and a want.** One run at a time; a request meanwhile is folded into one more
  run after it (`run!`, `kanban/bv/model/sync.bv`).
- **A queue and its flag.** Each change appended, applied in order to the state the one before
  left (the tickets model, before its listing went).
- **Hold and release.** Readers told to stop arranging while a rewrite is in progress
  (`hold!` / `release!`, `lists.bv`).

These are what T3 (or any atomic turn) would give for free, written as program logic.

## Where a turn opens

T2 opens a turn at every await. The source shows an await only at a call to another actor,
but the compiled code awaits in more places than that. On js a turn has opened at:

- a call of the actor's own private function, compiled as a message to itself (`#selfSend`);
- each element of a `List.map` / `filter` / `reduce` whose lambda is compiled the same way;
- a type's function on a value (`Lines.slugs(l)` in `keep!`);
- every statement `if`, compiled as an awaited async function
  (`js-wraps-a-statement-if-in-an-async-function`).

So where a turn opens is an artifact of code generation, not of the program, and it differs by
target: erlang and rust wait only in their wire waits. A reader of `relist!` sees no wait
between its two reads of `all`; on js there were several.

## Questions this raises

- **Should anything but a send to another actor open a turn?** "A turn opens only where the
  source waits on another actor" is narrower than T3 and needs no wire support: own calls,
  lambdas, branches and type functions run to completion within the turn on every target. It
  would make the board's first two bugs impossible, and the idioms above needed only around real
  sends. `js-calls-a-local-function-directly` (a direct call for a local callee, as an
  optimisation) moves toward it; whether a direct call still awaits is the point.
- **Is that rule a stepping stone to T3, or a substitute for it?** It leaves the cross-actor
  case (a write, a wait on another actor, a write) to the program, which is where `keep!` and
  `run!` came from.
- **Should the idioms be named by the language** (a serialised handler, a "latest only" run)
  rather than rewritten per program, until T3?
- **Can the compiler flag the hazard?** A handler that reads a cell, waits on another actor,
  then writes the same cell is the shape every incident above had.
