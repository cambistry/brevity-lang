---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/16a921783fcd384ddba1f1ab07cd79019cd556ec
---
# Develop plan to track and follow up on board.bv bugs and crashes

## Draft plan (2026-12-02), for the user to steer

What happens today: a JS exception in an actor's handler becomes `ex: { <op>: 'error' }` to its
caller (`src/codegen/javascript/classes.js`, the receive's `catch`), and the exception itself is
dropped: no message, no stack, nowhere. A crash outside a handler takes the process down with
the terminal restored and Node's trace on stderr, which the alternate screen has usually hidden
or the shell's scrollback lost. Finding the Editor's `as TicketFile: got Text` took a temporary
patch to that `catch`.

1. **Keep every fault.** The js runtime hands a handler's exception to the host (`binding.fault`)
   with the actor, op and message; opre appends it, with the stack, to a log the app names. For
   the board, `.scratch/faults.log` (notes/app-scratch-files-2026-12-01.md), so a fault survives
   the screen and the process. Rust and erlang report theirs the same way when they host.
2. **Say so on the screen.** When an `ex` reaches the view, the message line says
   `fault in <actor>.<op>: see .scratch/faults.log` rather than nothing or a blank screen.
3. **File from a fault.** A key (or `opre run kanban/bv --faults`) files the latest fault as a
   ticket in Exterminate, its log entry in the body, deduplicated by actor, op and message.
4. **Cover what tests miss.** Each fault filed gets a board-project test that reproduces it
   before its fix (the rule in memory/testing.md); and the board's smoke check — `--print`
   diffed against board.mjs's over the real .kanban — runs in `npm run test:board`.

## Decision (2026-12-02, the user)

(1) yes, logged in the app's `.scratch/faults.log`; (2) yes; (3) yes, a fault filed as a ticket
in Exterminate. Not wanted now: Tensile reading the log, and the `--print` diff in test:board.
