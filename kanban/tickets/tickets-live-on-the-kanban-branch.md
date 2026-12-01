---
created: 2026-12-01
---
# Tickets should live on the `kanban` branch; `main` records only what landed

Decided (the user, 2026-12-01). Kanban is live process, not permanent documentation, and ticket
churn (filing, edits, folder moves) is noise in `main`'s history.

## Today

- Ticket files are on `main`: open ones in `kanban/tickets/` (119), finished ones in
  `kanban/finished/` (393). A move to Review, Done or Won't Do is a `git mv` to `finished/`,
  committed with the work.
- Columns and order are on the orphan `kanban` branch, checked out at `.kanban/`
  (`.kanban/lists/<status>`, 513 lines, each a repo-relative path).
- The two halves drift: a list line can name a file a workstation doesn't have yet
  (`the-board-keeps-a-list-line-whose-ticket-it-cannot-find`); filing a ticket is a commit and
  push on `main` before the list line; board drops leave file moves uncommitted on `main`; and
  landing must first commit the ticket's text on `main`.

## Want

**On `kanban`:** ticket files in one folder, `.kanban/tickets/<slug>.md`, open and finished
alike. A ticket's column comes only from the lists, and a list line is the bare slug. Filing,
editing and moving a ticket are commits on `kanban` only.

**On `main`:** one file, `kanban/landed`: LF-separated slugs, one per line, no paths. A ticket's
slug is appended at the bottom in the commit its work lands in, so `git log -S <slug> --
kanban/landed` finds that commit.

- **Landed, not finished:** a line means the ticket's work landed. Review and Done get one, in
  the landing commit. Won't Do gets none (no work lands). A ticket rejected from Review keeps
  its line (its work did land); the fix's landing commit doesn't add it again.
- **`.gitattributes`: `kanban/landed merge=union`.** Two ticket branches that each append a last
  line would otherwise conflict when the second rebases onto `main`, stopping an unattended
  queue run.
- `kanban/columns`, `kanban/README.md`, `kanban/board.mjs` and its tests stay on `main` (code).

## The board (`kanban/board.mjs`)

- Tickets are read from `.kanban/tickets/`; `TICKETS`, `FINISHED`, `FINISHED_COLUMNS`,
  `EITHER_FOLDER_COLUMNS`, `folderOf`, `folderFor` and `fileTicket` go: no drop moves a file.
- `loadTickets` reads one folder; the "in both tickets/ and finished/" error goes.
- `ticketPath` and `slugOfPath`: a list line is a slug. Reading still accepts today's
  `kanban/tickets/<slug>.md` and `kanban/finished/<slug>.md` lines until the migration rewrites
  them, then drops them.
- `newTicket` writes to `.kanban/tickets/`, and the drop's commit includes `tickets/` as well as
  `lists/`. Each change to a ticket (new, edit, delete) commits and pushes on `kanban`, as a
  drop does.
- The watcher watches `.kanban/tickets/` instead of the two `main` folders. A ticket file in no
  list goes to the top of Inbox (there's no `finished/` to send it to Done).
- The full view's "(file in finished/)" flag and `--print` adjust. The split view shows
  `<slug>.md` as today.
- `kanban/__tests__/` (drop, move, watch, folder): scratch trees build `.kanban/tickets/` and
  slug lists; the folder tests go, replaced by "a drop moves no file" and a ticket in no list.
  `npm run test:board` green.
- `kanban/bv/` and `kanban/speculative/board.bv`: `board.bv` reads `../tickets/*.md` and
  `LISTED_PREFIX = "kanban/tickets/"`; update its paths and its README line ("tickets are
  kanban/tickets/<slug>.md on main").

## Migration (one-off, in this order)

1. On `kanban`: copy every file from `main`'s `kanban/tickets/` and `kanban/finished/` into
   `tickets/` as of now, and rewrite every list line to its slug. A slug in both folders, or a
   file in no list, is reported, not guessed. Commit and push `kanban`.
2. On `main`: `git rm -r kanban/tickets kanban/finished`; write `kanban/landed`, seeded with the
   slugs now in `finished/` that are in Review or Done (not Won't Do), in the order of their
   landing commits where `git log` shows them, else alphabetically; add the `.gitattributes`
   line. Ship the new board in the same commit. Ticket history before this stays in `main`'s log.
3. Every workstation: pull both branches and restart its board. An old board writing paths
   into the lists would mix forms, which the reader tolerates until step 1's rewrite is
   everywhere.

## Docs and memory

- `kanban/README.md`: where tickets live, the slug lists, `kanban/landed`, no folder moves,
  Blocked / Rejected without its folder note.
- `memory/workflow.md`: filing is a commit and push on `kanban` only (no `main` commit or
  push); ticket edits and decisions are made in `.kanban/tickets/`; "Moving to Review means `git
  mv` … to `kanban/finished/`" becomes "the landing commit appends the slug to `kanban/landed`";
  ticket state is definitive in `.kanban` (not "the main checkout").
- `memory/ticket_worktrees.md`: a worktree reads tickets at `../../.kanban/tickets/`; the
  Blocked section and decisions are written there; Landing step 1 (commit the ticket's file on
  `main`) goes; the Rejected section loses "its file stays in `kanban/finished/`".
- References to `kanban/tickets/…` or `kanban/finished/…` in `notes/` (e.g.
  `type-namespaces-2026-11-25.md`, `file-views-and-codecs-2026-11-27.md`) become bare slugs.

## Watch for

- **Decisions in tickets leave `main`.** Design belongs in `notes/` (`memory/workflow.md`): a
  ticket's `## Decision` section is working notes. Anything lasting goes in a note before the
  ticket closes.
- **More concurrent writes on `kanban`:** text edits join list moves, from the board, agents and
  the user. A rebase conflict on one ticket file is possible; the pull-before-push rule stands.
- The fix for `the-board-keeps-a-list-line-whose-ticket-it-cannot-find` (queued) mostly stops
  mattering once both halves are on one branch: check what's left of it before working it.

Done when tickets live only on `kanban`, `main` has `kanban/landed` with its union merge, the
board reads and writes only `.kanban`, its tests are green, and the README and memory describe
the new flow.
