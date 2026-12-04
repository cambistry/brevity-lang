---
created: 2026-12-04
---
# board keeps horking the MBP ESC key

The MBP is a MacBookPro14,3: Esc is a Touch Bar key, drawn by `TouchBarServer` and
`ControlStrip`. Reset: `sudo pkill TouchBarServer; killall ControlStrip` (both restart).

## Findings (2026-12-04)

- The failure, in the system log: ControlStrip's "DFR status" (Touch Bar state) flips between
  `0x5` and `0x1` every few minutes (`0x1` dark/idle, `0x5` lit). When Esc goes, it goes to
  `0x1` and never comes back until the reset: Dec 3 07:51:31 (reset 08:10), Dec 4 12:11:44.
  ControlStrip logged a render timeout ("fence tx observer timed out") at 12:07:29.
- Both times a full test suite was running: Dec 3 a `land.mjs` from 07:45:54, Dec 4 an
  `npm run test` from ~12:05. Load average 20–23 on 8 cores (rust builds). The board was
  running both times too, so it isn't ruled out; load is the variable that lines up. Most
  suite runs don't kill it, so load alone isn't sufficient: it may take the Touch Bar going
  idle while the machine is starved.
- The board touches nothing the Touch Bar reads directly: alt screen, hidden cursor, SGR mouse
  reporting, raw mode, and the window title (OSC 0/1/2; on Apple Terminal emptied on exit),
  all restored on exit, SIGTERM and SIGHUP. Not on SIGKILL or SIGINT sent from outside.
- Two boards were running: the old `npm run board` (ttys001, since Dec 3 08:12) and the bv
  board (ttys006, since 11:56).

## Watching

`.scratch/touchbar-watch.sh` (gitignored, started detached) appends each state change to
`.scratch/touchbar-watch.log` with the load and counts of jest, rustc and board processes.
The next time Esc goes, its last line says what was running when it went dark.

To separate the two: let the Touch Bar idle out during a full suite with no board running,
then with a board idle and no suite. If it dies only under load, the fix is the suite's
priority (`npm run test` under `nice`/`taskpolicy`), not the board.
