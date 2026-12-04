---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/1ef4afa483d950edd226edd8a52df3d87ae2a0d4
---
# opre keeps every fault: a handler's exception, and a crash, logged with its stack

notes/board-faults-2026-12-02.md, (1). The js runtime's receive `catch`
(`src/codegen/javascript/classes.js`) drops the exception and replies `ex: { <op>: 'error' }`.
Hand it to the host (actor, op, message, stack) as well; opre appends each to a log the app
names, and a process crash too before it exits. The app names the log to the host
(`opre run --faults <path>`), and the host writes it (decided 2026-12-02, the user): a log
written by the app could fault and lose the entry. The board's log is `.scratch/faults.log`.

Done when: a test app whose handler throws leaves an entry in its log with the stack; a crash
does too; the caller's `ex` is unchanged.

## Decision (2026-12-02, the user)

The host writes the log: the app names it when it starts, `opre run --faults <path>` (the board:
`.scratch/faults.log`), and opre appends each fault (the actor, the op, the message, the stack),
and a process crash before it exits.
