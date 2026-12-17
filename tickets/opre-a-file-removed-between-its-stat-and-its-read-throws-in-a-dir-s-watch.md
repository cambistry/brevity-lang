---
created: 2026-12-17
---
# Opre: a file removed between its stat and its read throws in a Dir's watch

Found readying `overloads-are-tuples-b-the-semantics` (the branch doesn't touch `opre/` or `kanban/`).
`kanban/bv/__tests__/sync.test.js`, "a ticket's text edited here and there: origin's kept, this
one's left in the stash, and the board says so", failed once in a full `npm run test`:

```
ENOENT: no such file or directory, open '…/board-sync-Cl6Iux/.kanban/lists/review'
  at Object.current (opre/file.mjs:95:19)
  at changed (opre/dir.mjs:113:39)
  at FSWatcher.<anonymous> (opre/dir.mjs:125:7)
```

`current` (opre/file.mjs) stats the file, then reads it; a `git stash` or checkout that removes
the file in between makes `readFileSync` throw, and the throw escapes the watcher's callback.
`main` has the same code. A missing file at the stat already reads as `{ text: null, version: null }`.

## Work

- A file gone by its read is missing, as one gone by its stat is: no throw from a watch.
- A test that removes a watched file between the two (a hook, or a stubbed read), on opre.
