---
created: 2026-12-04
---
# Fix: board keeps horking the MBP touchbar ESC key

Problem: with the board running, Esc goes dead (no Esc reaches the app) until the Touch Bar is reset.

Expect: Esc keeps working.

The MBP is a MacBookPro14,3: Esc is a Touch Bar key, drawn by `TouchBarServer` and
`ControlStrip`. Reset: `sudo pkill TouchBarServer; killall ControlStrip` (both restart).

## Findings (2026-12-04)

- When Esc is dead the Touch Bar still takes the touch: ControlStrip logs `sendAction` pairs for
  each tap (12:19:21–22, while dead), but no Esc reaches the app. Restarting TouchBarServer
  rebuilds its virtual keyboard (`IOHIDUserDevice … Start`), which is why the reset works. The
  break is in that hand-off, not in the display.
- ControlStrip's "DFR status" (`0x1`/`0x5`) does not show the failure: it reads `0x1` with Esc
  working, right after a reset. Timing from it, and the load theory built on it, are void.
- The board, in the minutes Esc broke (12:17:31–12:19:45): two repaints, plain text and SGR
  colour only; no OSC (title, Touch Bar) sequences, no stray control characters. It writes
  only to its tty, which has no path to the Touch Bar's keyboard device. Not proven innocent:
  it was running both times Esc broke.
- Secure input is held by loginwindow (pid 171), also while Esc works: not the cause.

## Blocked

Waits on the next time Esc dies: the capture below, taken before the reset, to compare
with `~/esc-working.log` (taken 2026-12-04 while it worked; the Touch Bar's keyboard is
`TouchBarUserDevice`, 0x100014cf4 / 0x100014cf8). Nothing else to do until then.


When Esc is dead, before resetting, capture its state:
`log show --last 15m --style compact --predicate 'process == "TouchBarServer" OR process == "ControlStrip" OR subsystem BEGINSWITH "com.apple.iohid"' > ~/esc-dead.log; ioreg -l -w0 | grep -i SecureInput >> ~/esc-dead.log; hidutil list >> ~/esc-dead.log`.
Then compare with the same after the reset. Meanwhile, Caps Lock mapped to Escape (System
Settings, Keyboard, Modifier Keys) gives an Esc that doesn't depend on the Touch Bar.

## Hammered (2026-12-04, 13:57–14:21)

`.scratch/hammer.py` (gitignored) runs the bv board in a pty in a Terminal window, passes all
it draws through (alt screen, mouse modes, title, paints), and drives it read-only: arrows,
peek open and closed with Esc, filter typed and cleared, wheel and clicks, Esc on the board,
the editor hand-off (`EDITOR=true`: screen given back and retaken), split toggled, resizes;
each cycle ends by `q`, ctrl-c or SIGTERM. 40 cycles at 200×50 (multi-column), 60 steps each,
after 30 earlier cycles in a too-narrow pty (a driver bug: width and height swapped). Esc kept
working throughout (the user tapping); the Touch Bar's log had no errors or timeouts. Every
quit restored and exited.

Not reproduced by the board's own output and input. What remains: the board's long life (the
failures came after hours), and something else on the machine at those moments.

