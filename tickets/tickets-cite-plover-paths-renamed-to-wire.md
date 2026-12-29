---
created: 2026-12-24
---
# Tickets should cite the wire paths that plover paths were renamed to

Follow-up of `rename-plover-to-wire`.

Today: that branch renames `plover` to `wire` throughout `main`: `plover/` → `wire/`, `plover.mjs` →
`wire.mjs`, `npm run plover` / `test:plover` → `wire` / `test:wire`, `__tests__/plover/` →
`__tests__/wire/`, `src/plover*.js` → `src/wire*.js`, `src/codegen/plover_tokens.js` →
`src/codegen/wire_tokens.js`, the 20 `notes/plover-*.md` → `notes/wire-*.md`, and `docs/PLOVER.md`
deleted for `docs/Wire.md`. It leaves the `kanban` branch alone, so once it lands, tickets in
`.kanban/tickets/` cite paths that no longer exist.

`tickets-cite-opre-paths-renamed-to-plover` (To Do) is the same work for the rename before; done
together, an `opre` path goes straight to its `wire` name.

## Expect

- Every path, file name, npm script and note name in `.kanban/tickets/` that the rename moved
  cites its new name, as the rename's mapping has it (the landed commit's `git diff --name-status
  -M` is the table).
- Left as they are: slugs and ticket file names that hold "plover" (identifiers: `depends_on` and
  list lines name them); `notes/naming-opre-2026-12-16.md` and `notes/naming-wire-2026-12-23.md`;
  a finished ticket's prose about the protocol (history). An open ticket's prose reads better as
  Wire; the call is the worker's per ticket.
- A check after: `git grep -E 'notes/plover-|plover/|plover\.mjs|test:plover|__tests__/plover|npm
  run plover|src/plover|PLOVER\.md'` over `tickets/` finds nothing but slugs.
- Commits on `kanban`, files staged by name, pulled first: other sessions leave uncommitted ticket
  edits in `.kanban`.
