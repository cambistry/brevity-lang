---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/2f4bb7d79535b520d365c88f9911a20afe7e1102
---
# A `#{ }` snapshot of a changing cell inside a live string

`notes/live-text-holes-2026-12-05.md`: a `#{ }` part of a string with a `{{ }}` hole is read
once, as the string is made. A live string is one hole closure that re-runs the whole string on
each change, so a snapshot part that reads a changing cell would be read again. Today that is
refused (`A '#{ }' in a string with a '{{ }}' hole reads 'x', which changes`).

Want: such a snapshot allowed and read once: the string's closure keeps the value read when the
string was made. That needs a hole closure to capture values, which holes don't today (a hole
reads only its actor's state).

## Decisions (defaults taken while working the queue, 2026-12-05)

- The snapshot is kept in a hidden `*Text` cell per changing `#{ }`, written just before the
  statement that makes the string. A hole's address is per place written, not per making: a
  string made again reads again, and every holder of that hole sees the newer snapshot.
- Bound at the actor's level: the cell starts with the snapshot's text. Replied by a function:
  made at each call, and at a call of it in its own actor.
- The write is the string's own: it doesn't make the function a writer (no `!`).
