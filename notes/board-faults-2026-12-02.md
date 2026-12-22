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

## Who writes the log: the host

The app names a log when it starts, `plover run --faults <log>`, read from the app's folder (the
board: `--faults .scratch/faults.log`), and the host writes it: a fault log that can itself fault
is the wrong failure, and the host writes only a path it was given. (The other way, a `system/`
actor telling the app of each fault and the app writing through `File`, loses a fault in the
writer and can't keep a crash.)

- **How a fault reaches the host.** A js actor's receive `catch` hands its binding's `fault` the
  op, the message and the exception, and replies the same `ex` as before. A class's instance
  hands it to the actor that made it, and so on up to the host.
- **The log.** One JSON object to a line: `time`; `actor` (its file, from the app's folder), `op`
  and `message`; or `crash: true` for the process; `reason` (the exception's message, or the
  `bvEx` its caller sees) and `stack`. A process crash (an uncaught exception or rejection) is
  appended, then printed to stderr, and the process exits 1.
