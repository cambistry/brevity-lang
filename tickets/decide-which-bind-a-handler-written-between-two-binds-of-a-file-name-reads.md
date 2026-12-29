---
created: 2026-12-19
---
# Decide: which bind a handler written between two binds of a file name reads

From `a-value-bound-again-at-file-level-is-an-internal-error` (2026-12-19). Decided there: a
function made between two binds of a file-level name reads it as bound where it's made; a handler
reading the name reads the last bind. The decision's example has the handler after the rebind:

```brevity
g = 5
@early = () -> g
g = 6
@late = () -> g
```

Today: that branch takes one rule for every function, a handler too: each reads the bind in force
where it's written (`early` 5, `late` 6).

Expect: not decided. The other reading: a handler always reads the last (`early`
6), since a handler runs only once the file is made.

Decide: which.
