# plover reuses a build whose inputs haven't changed (2026-12-03)

Adds to notes/board-host-2026-11-27.md (where plover builds an app's files to js).

## Decision

A file's build is reused when it would compile to the same code. That code depends on:
- its source;
- the compiler: `src/` (the js runtime with it) and `index.js`;
- its address in the app (`fileName`);
- the interface of each actor it uses: a `.bv` dependency's service, an `.mjs` actor's
  `document`, a host service's document.

The key is a hash of these, kept in `build.json` beside `build.mjs`, with the file's `use`s, the
compile's warnings and its own service. A dependency whose body changed but whose interface
didn't leaves the files that use it as they are.

A launch reads each source and hashes the compiler (about 5 ms over 110 files). While a file's
source and the compiler match its record, the `use`s are the record's, so the compiler is not
loaded at all. It loads only when some file compiles. Loading the compiler takes about 70 ms.

A reused build reports its warnings again, as its compile did: they are kept in the record.

## Measured

The board (`kanban/bv`, 11 files compiled, 15 actors): 965 ms to build cold, 10 ms reused in a
fresh process.

## Open

- A change to only a comment in `src/` rebuilds everything. That is cheap enough not to matter.
