---
created: 2026-12-27
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-brevity-board-s-copy-outgrows-localstorage
---
# The Brevity board's copy outgrows localStorage

Follow-up of `the-brevity-board-polls-the-branch-and-keeps-a-local-copy`. The board keeps every
file of `kanban` it reads in the page's localStorage, by sha: about 3 MB for the branch's 1400
files (2026-12-27), against a quota of about 5 MB in WebKit. Past it, `Storage.put!` answers
`{ put!: full }`, which ends the reader that met it (`fetchFile!` keeps the file last, so the
board still shows it); later visits read the files not kept again.

## Decision (2026-12-27, the user)

The copy keeps by column:

- **Done:** the last 30 or so tickets whole, as any other column's; older ones by title alone,
  shown greyed out. A title still needs the file read once (its `# ` line), so an older Done
  ticket is read, its title kept, its text dropped.
- **Nope:** by title alone, as an older Done ticket: each read once (and again when its sha
  changes), its title kept, its text dropped.
- Every other column as now.
- Old shas dropped on each new head (a sha the head's tree doesn't name), so the store stays at
  what the head shows.

"The last 30" is by `lists/done`'s order: a board move puts a ticket at the bottom, so the bottom
30 are the newest.

`put!` on a full store stays an exception, as built (a default, 2026-12-28): with the copy kept
by column, the store is far below the quota, and the board has no `catch` to take a `false` by
either.

## Done

- site/board/board.bv:
  - `keep!` keeps a file's text, in memory and in Storage. A ticket that `shortest` names is kept
    as `shortOf` gives it: its text up to its `# ` title line, front matter included. Those are
    the tickets in Done above its bottom 30, and in Nope. Its card reads the same (title,
    `depends_on`) and is greyed (`card short`; `.card.short .title`, style.css).
  - `sync!` reads `columns` and `lists/*` first, at once and in order, since they say which
    tickets are short. A ticket now short but kept whole is kept short, so one a move pushes past
    the newest 30, or a copy kept whole before this, shrinks.
  - `take!` drops each sha the old head named and the new one doesn't, in memory and in Storage.
- `Storage.remove!(key)` (src/codegen/browser/dom_documents.js, runtime.js): `localStorage.removeItem`,
  replying `[]`.
- Not dropped: entries kept before this under heads other than the last one seen (the board kept
  every sha it read). `take!` diffs the last head's files alone; a store holding such entries
  keeps them until the page's storage is cleared.
- A ticket that leaves Nope, or old Done, keeps its short copy until its file changes. Its card is
  the same either way.
- Tests:
  - `__tests__/browser/board_page.dom.test.js`, "what its copy keeps": 31 Done, one Nope. The
    oldest Done and the Nope kept short and greyed, the rest whole. A commit that adds a 32nd Done
    shrinks the ticket it pushes out; the old shas of the files it changed are dropped.
  - `storage_and_clock.dom.test.js`: `remove!` through a handler and sent direct.
- Found: `a-service-call-s-local-arg-in-a-loop-is-evaluated-before-the-loop` (Exterminate).
  `keep!(l, HTTP.get(rawUrl(head, pathOf(l))))` in a `repeat` compiled the `rawUrl` call ahead of
  the loop. Worked around by binding the URL first.

### Probed

Live, WebKit, the real `kanban` branch (1419 files), the board served from the branch:

| | before (`main`) | branch |
|---|---|---|
| store after a first visit | about 3 MB | 1.04 MB: 1421 entries, 396 kept whole |
| columns shown | all 1405 tickets | all 1405 tickets |
| a revisit | columns at 2 s, 1 API call | the same |

Compiled (browser): `Storage.remove!` is refused on `main` (no such op) and compiles on the
branch. Not probed: a store kept by `main`'s board shrinking under this one, live (the trim is
the dom test's "a commit" case).
