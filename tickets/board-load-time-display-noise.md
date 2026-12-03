---
created: 2026-12-03
---
# Board: load time display noise

When bv/board is first loaded, the tickets displayed all have "(not found here: no ticket file in this checkout)" for about 3/4 of a second before the actual ticket files load.

Want: wait for full ticket load before displaying any tickets:wq.

Also: greying out the entry is probably better UI, and might make the current load behavior acceptable.
