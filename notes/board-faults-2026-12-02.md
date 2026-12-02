# The board's faults — 2026-12-02

Decided with the user (`develop-plan-to-track-and-follow-up-on-board-bv-bugs-and`). Builds on
`app-scratch-files-2026-12-01.md`.

## What a fault is today

A JS exception in an actor's handler becomes `ex: { <op>: 'error' }` to its caller
(`src/codegen/javascript/classes.js`, the receive's `catch`), and the exception is dropped: no
message, no stack. The caller sees only that something failed. A crash outside any handler ends
the process: the terminal is restored and Node's trace goes to stderr, where the alternate
screen or a lost scrollback usually hides it.

## Decision

1. **Every fault is kept.** A handler's exception goes to the host with the actor, the op and
   the message that raised it, and its stack. The board appends each to `.scratch/faults.log`,
   in its own tree, so a fault outlives the screen and the process. A crash of the process is
   kept the same way before it ends.
2. **The board says so.** When an `ex` reaches the view, its message line names the fault (the
   actor and the op) and the log, in place of nothing or a blank screen.
3. **A fault files a ticket.** The latest fault becomes a ticket in Exterminate, its log entry in
   the body; the same actor, op and message files one ticket, not one per occurrence.

Not now: Tensile reading the log; the bv `--print` diffed against board.mjs's in the board suite.

## Open: who writes the log

The host names no place for an app's state, so the log's path is the app's. Two ways:
- the host tells the app of each fault, as a subscription (a `system/` actor, as the clock is),
  and the app writes it through `File`: the host stays out of the app's tree, but a fault in
  the writer itself is lost;
- the app names a log to the host when it starts (`opre run --faults .scratch/faults.log`), and
  the host writes it: nothing is lost, and the host writes a path it was given, not one it chose.

Leaning to the second: a fault log that can fault is the wrong failure.
