# Kanban

Tickets are `<slug>.md` files on the `kanban` branch, in `.kanban/tickets/`, open and finished alike (see Board). `main` records only which tickets' work landed: `kanban/landed`.

```
---
created: 2026-11-24
---
# Title

Description: the problem, the expected behaviour, and pointers
(tests, notes/, source files).
```

### Bugs and features

A **bug** is behaviour that is wrong: silent acceptance, a wrong reply, a crash, a leaked internal name, a misleading error. A clean refusal of something designed but unbuilt ("not supported yet") is a feature, not a bug.

- A bug's title starts with `Fix:` and states the problem (`Fix: \`over\` accepts an Integer as the list`) or the fix with "should" (`Fix: a typed local should refuse an unrelated class`).
- Other titles keep their prefix (`Investigate:`, `Design:`, `Explore:`, `Q:`). A title must not read as a description of current behaviour when it names a desire: `A type should be able to extend a type`, not `A type extends a type`.

Every sentence in a body is labelled as either current state or desired state:

- Bugs: `Problem:` (what happens today) and `Expected:` (what should happen).
- Features: `Today:` (what exists or happens now) and `Want:` (what should exist).
- A label heads its paragraph or list and covers all of it. Context, repros, pointers and task lists (`Decide:`, `Find:`, `Done when:`) may stand unlabelled, as long as they don't make a claim about what happens or should happen.

```
# Fix: `over` accepts an Integer as the list

Problem: both compile, with no form behind them:

    (code)

Expected: a non-list fails where it's met.
```

A ticket's column comes only from the lists on the `kanban` branch (see Board). Filing, editing and moving a ticket are commits there; none touches `main`.

`kanban/landed` on `main` holds one slug per line: the tickets whose work has landed. A ticket's slug goes at the bottom in the commit its work lands in, so `git log -S <slug> -- kanban/landed` finds that commit. Review and Done tickets have a line; Won't Do ones don't (no work lands). A ticket rejected from Review keeps its line, since its work did land, and the fix's landing commit doesn't add it again. Two branches that each append a line would conflict when the second rebases, so `.gitattributes` merges the file as a union.

Columns, in board order (from `kanban/columns`): `inbox`, `plan`, `backlog`, `exterminate`, `todo`, `queued` (the work queue, in order), `active`, `blocked` (Blocked / Rejected), `review`, `done`, `future`, `someday`, `wont-do`.

## Board

Tickets, columns and the order within them live on the `kanban` branch, checked out as a gitignored worktree at `.kanban/`. It holds `tickets/<slug>.md` and `lists/<status>`, one slug per line. The app (`kanban/board.mjs`) and its `columns` file are on `main`. That branch shares no history with `main`, so ticket churn never appears in `main`'s log.

Setup, once per machine:

```
git fetch origin kanban
git worktree add .kanban kanban
```

(Before the branch is on origin, the first machine creates it with `git worktree add --orphan -b kanban .kanban`.)

Run `npm run board`.

- Arrows (or `hjkl`) move the cursor; up/down wrap around a column, left/right stop at the ends; `g`/`G` and PgUp/PgDn jump.
- Columns are 40–50 characters wide, as many as fit (two hold, narrower, down to a 45-wide screen), refitting on resize; moving past the edge scrolls them (`‹`/`›` mark hidden ones). A column's header shows its count; the cursor's column shows the position too, as `Inbox 3 / 16`.
- Enter shows the ticket, with its column as status; arrows walk to the neighbouring tickets as on the board, PgUp/PgDn scroll, `d` deletes it (after a y/n confirm) and shows the card now in its place, or the column's last; Enter or Esc returns.
- The board opens in split mode: the board in the top three quarters, the selected ticket's title, date, file name and body (cut to fit) below. `f` toggles between it and the full board. Everything else works as usual.
- `/` filters: as you type, the board shows only tickets whose title or slug contains every word typed, in any order, ignoring case, and counts only those. Space separates words (`set view`), and arrows still move. Enter or `/` keeps the filter and returns to the board's keys, where space grabs again; Esc clears it, there or later. The cursor stays on its ticket while it matches, and moves to the nearest column with a match when its own has none. Under a filter a carried card passes one shown card per step and lands beside it among all of the column's cards. `n` clears the filter.
- Space grabs a card; arrows carry it within or across columns; space or Enter drops it, Esc cancels.
- `m` moves a card by its column's name: type the start of a column's name or slug (ignoring case) and the card goes to the top of the first such column, alphabetically, as you type; backspace to nothing puts it back. Enter or space drops it there, Esc puts it back where it was.
- `e` edits the ticket body (front-matter stays out of the editor) in `$VISUAL`/`$EDITOR`, `d` deletes the selected ticket (after a y/n confirm), `n` creates a ticket at the top of the current column, `r` reloads, `q` quits.

Each change the board makes (a drop, a new, edited or deleted ticket) commits `lists/` and `tickets/` on `kanban` and pushes them. While open, the board fetches every 15 s (`KANBAN_POLL` seconds) and rebases onto other machines' changes. The lists decide the columns, and a drop moves no file: a move shows on other machines as soon as `kanban` syncs. A list line whose ticket file isn't here yet shows as a card that says so, and keeps its place. The board watches `tickets/` and `lists/`. A ticket no list holds is unfiled: it shows in a `(unfiled)` column at the far right, there only while one is, newest first. That column has no list file, and the board never files a ticket itself: a drop into a column does, and no card can be carried back into it. A list line written as a path (`kanban/tickets/<slug>.md`, `kanban/finished/<slug>.md`) reads as its slug and is written back as one.

`npm run board -- --print [status…]` prints the board as text.
