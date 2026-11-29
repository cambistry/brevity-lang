---
created: 2026-11-29
---
# A terminal should be an actor beside the board, and restore the terminal whatever happens

From planning the opre sequence (2026-11-29). Follows `a-clock-actor-beside-the-board` (the
subscription pattern). The terminal code to lift is in `kanban/board.mjs`.

```brevity
use Terminal = "./terminal"
Terminal.enter(title: "Kanban")...
sub Terminal.key, (key) { … }
sub Terminal.size, (columns: Integer, rows: Integer) { … }
Terminal.paint(lines: …)...
Terminal.hand!(command: "vi file")
Terminal.leave...
```

Want: `kanban/bv/terminal.mjs`, an opre actor:
- `enter(title:)` and `leave`: the alternate screen, raw mode, the title, mouse reporting off
  and on, as `board.mjs` does;
- `paint(lines:)`;
- `key` and `size` as subscriptions: keys decoded (`"up"`, `"enter"`, `"esc"`, `"space"`, or
  the character), size on start and on every resize;
- `hand!(command:)`: gives the terminal to a command and takes it back, replying its exit code.

It restores the terminal on exit, on SIGTERM and SIGHUP, and on a crash, whatever state the
program is in. Its streams come through the binding, so tests drive it with stand-ins. Tested
in `kanban/bv/__tests__/`, exact replies.

## Decisions (2026-11-29)

- On SIGTERM or SIGHUP: restore the terminal, then exit with 128 plus the signal's number, as a
  shell reports it. On a crash: restore, then let the crash go on as it would have.
