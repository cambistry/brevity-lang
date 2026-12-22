---
created: 2026-12-22
depends_on: rename-opre-host-and-other-opre-references-and-files-to
---
# Tickets cite opre paths renamed to plover

Follow-up of `rename-opre-host-and-other-opre-references-and-files-to` (review, 2026-12-22). That
branch renames `opre` to `plover` throughout `main`: `opre/` → `plover/`, `opre.mjs` →
`plover.mjs`, `npm run opre` / `test:opre` → `plover` / `test:plover`, `__tests__/opre/` →
`__tests__/plover/`, `src/opre.js` → `src/plover.js`, and 21 notes (`notes/opre-*.md` →
`notes/plover-*.md`). It leaves the `kanban` branch alone, so once it lands, 119 tickets in
`.kanban/tickets/` cite paths and commands that no longer exist.

## Want

- Every path, file name, npm script and note name in `.kanban/tickets/` that the rename moved
  cites its new name, as the rename's own mapping has it (the branch's `git diff --name-status
  -M` is the table; a note renamed is cited by its new file name).
- Left as they are:
  - **Slugs and ticket file names** that hold "opre" (in `lists/` and `tickets/`): they are
    identifiers, and a slug renamed breaks every `depends_on` and list line naming it.
  - **`notes/naming-opre-2026-12-16.md`,** which keeps its name on `main`.
  - **Wire quotes and prose** about the protocol, unless the rename changed the string on `main`.
    Prose saying "Opre" in a finished ticket is history; open tickets read better as Plover, and
    the call is the worker's per ticket only where the text is a path.
- A check after: `git grep -E 'notes/opre-|opre/|opre\.mjs|test:opre|__tests__/opre|npm run
  opre|src/opre'` over `tickets/` finds nothing but cites of the naming note.
- One commit on `kanban` (`ticket: tickets-cite-plover-paths`, or per ticket), files staged by
  name, pulled first: other sessions leave uncommitted ticket edits in `.kanban`.
