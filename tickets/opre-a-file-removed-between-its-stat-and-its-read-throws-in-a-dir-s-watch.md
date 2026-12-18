---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/opre-a-file-removed-between-its-stat-and-its-read-throws-in-a-dir-s-watch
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

## Done

- `opre/file.mjs` `current`: a read that finds the file gone (`ENOENT`) is missing,
  `{ text: null, version: null }`, as a stat that does; any other failure is thrown. The read is
  `createFiles`' `read` option (default `readFileSync`), so a test can remove the file between
  the stat and the read. A Dir's watch reads through `current`, so it's covered with it.
- Test: `__tests__/opre/files/read_gone.test.js` (opre): a file removed by the read is missing;
  another failure of the read is thrown.

### Probed

| Case | `main` | branch |
|---|---|---|
| file removed between stat and read | `readFileSync` throws `ENOENT` out of `current` (the watch's callback) | missing, `{ text: null, version: null }` |
| file missing at the stat | missing | the same |
| read fails otherwise (`EACCES`) | thrown | thrown |

No compiler or target change: readied on opre's and the board's tests (`kulakanban` runs this
`opre`; `createFiles`' new option has a default, its callers unchanged).
