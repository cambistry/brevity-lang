---
created: 2026-12-03
---
# Design: one bv board should be able to serve another project's .kanban

Design and investigation.

Expect: one build of the bv board, the one in this repo, can be started against another project's `.kanban` (kulakanban's first), so that project holds only its data and not its own copy of `kanban/`. How isn't decided.

## Today
- `~/code/kulakanban` runs a copy of `kanban/` on this checkout's `opre`, reached by a relative path. Board fixes land here and then have to be copied there.
- The board finds its data only through file-relative paths in its own source, so a copy always reads the `.kanban` beside where it sits:
  - `kanban/bv/__main__.bv`: `../../.kanban/.git`, and `Git.run!(dir: "../..")` for the repo root
  - `model/tickets.bv`, `model/lists.bv`, `model/claims.bv`: `../../../.kanban/{tickets,lists,claims}`
  - `model/sync.bv`: `Git.run!(dir: "../../../.kanban")`, in 4 places
  - `model/lists.bv`: `columns`, beside the board's source
  - `view/editor.bv`, `view/faults.bv`: `../.scratch`
  - `system/station.mjs`: the station name, from git config in the board's source folder
- The scripts don't agree. `land.mjs` and `setup.mjs` take the repo from the folder they're run in (`git rev-parse --show-toplevel`). `claim.mjs` takes it from its own location (`HERE/..`).
- The opre host already runs several apps, and each one's paths that start with `/` are read from that app's root folder.

## Questions
- **Where the board folder is set.** Two candidates:
  1. opre resolves a named folder set when it starts (`File("@board/tickets/*.md")`, `opre run kanban/bv --board <dir>`). Paths stay fixed in the source, and other apps can use the feature. Leaning this way.
  2. The board reads the folder from `Process` when it starts and builds its `File`/`Dir`s from it. Can Brevity make those resources from a path worked out at runtime? Check before weighing this.
  3. Something else: a per-project config file the board looks for, the folder it was started from, …
- **What belongs to the board's code and what to the project.** `columns`, `.scratch` (the editor's drafts, the fault log), the station name, and `land.mjs`'s test command: per project or shared?
- **The scripts.** `claim.mjs`, `land.mjs`, `setup.mjs`, `station.mjs`: all take the repo from the folder they're run in? `land.mjs` also lands onto `main` and tests with this repo's suite. Is that only for this repo, or does another project need a landing too?
- **Builds.** `.opre-build` sits beside the source, so both instances would share it. Is that safe with two hosts at once (writes, watching)? Is it still right if the two projects ever pin different board versions?
- **Version coupling.** If kulakanban runs this checkout's live board, a board change here goes to it at once, broken ones included. Is that right, or should it follow a pinned version, e.g. `main` only?
- **Is this repo still where the board lives?** It's here because opre and Brevity are built here. Does serving a second project change that, now or later?
- **How kulakanban moves over** from its copy, and what it keeps (its `.kanban`, its `columns`).

## Not in scope
Building it. This ticket ends in a note in `notes/` with the decision, and in implementation tickets.
