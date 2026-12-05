---
created: 2026-12-05
---
# A `#{ }` snapshot of a changing cell inside a live string

`notes/live-text-holes-2026-12-05.md`: a `#{ }` part of a string with a `{{ }}` hole is read
once, as the string is made. A live string is one hole closure that re-runs the whole string on
each change, so a snapshot part that reads a changing cell would be read again. Today that is
refused (`A '#{ }' in a string with a '{{ }}' hole reads 'x', which changes`).

Want: such a snapshot allowed and read once: the string's closure keeps the value read when the
string was made. That needs a hole closure to capture values, which holes don't today (a hole
reads only its actor's state).
