---
created: 2026-12-18
---
# Fix: the board's watch reads a file git is replacing, and throws

Met readying `an-overload-that-reads-its-function-s-names-is-no-value` (2026-12-18).

Problem: the full suite's board run failed once in `kanban/bv/__tests__/sync.test.js` ("a ticket's
text edited here and there: origin's kept, this one's left in the stash, and the board says so"),
green three times after alone.

```
ENOENT: no such file or directory, open '…/board-sync-…/.kanban/lists/review'
  at Object.current (opre/file.mjs:95:19)
  at changed (opre/dir.mjs:113:39)
  at FSWatcher.<anonymous> (opre/dir.mjs:125:7)
```

A watch event for a file (`lists/review`, rewritten by a git operation) reaches `current()`, which
`stat`s and reads it; between the two, or before, the file is gone, and the read throws out of the
watcher's callback.

Expect: a file that is gone when its change is read is read as missing (as `file.mjs` reads a
missing file elsewhere, `read` → missing), never thrown from the watcher; a test that removes a file
between its event and its read.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). Fixed by 4a1c947d3: a file gone between its stat and its read is read as missing. Test: `read_gone.test.js` (`__tests__/wire/files/`).
