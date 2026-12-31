---
created: 2026-12-27
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-js-board-keeps-its-column-and-scroll-on-a-refresh
---
# Fix: the JS board loses its column and scroll on a refresh

Reported by the user (2026-12-27).

Problem: refreshing site/board-js/ (https://cambistry.github.io/brevity-lang/board-js/)
jumps to Inbox, the first column.

Expect: it stays on the column it was showing, scrolled where it was. A reload (the browser's, or
the page's ↻) opens on the same column, with that column's scroll position; a ticket open at the
reload stays open. The column is likely kept in the URL's hash and the scroll in `sessionStorage`
(or the hash); a first visit with neither opens on WIP, as it does today.

## Done

On `t/the-board-reads-and-shows-what-is-there`, commit 839b37938.

- The jump: the page's ↻ (`load()`) put "Loading…" in the row first, which reset its scroll;
  the row's scroll handler then marked column 0 and rewrote the hash to `#inbox`, which `load()`
  read after. The hash is read before, and the row's scroll is ignored while it loads.
- The scroll: each column's `scrollTop` kept in `sessionStorage` (`board-js:scroll`, by
  status) as it scrolls, and put back after a load, the browser's reload or the ↻.
- A ticket open at a reload, and a first visit on WIP, as before (now tested).
- Test (`kanban/__tests__/board_js.test.js`, the board project): the page in chromium
  (playwright), from a stub origin, GitHub's API and raw files stubbed with three columns.

### Probed

| What | Result |
|---|---|
| the old page, ↻ on `#queued` | lands on Inbox, hash `#inbox` |
| the old page, browser reload after scrolling Queued to 500 | Queued, scroll 0 |
| the new page, both | Queued, scroll 500 |
| `board_js.test.js` against the old page | 1 of 3 fails (the scroll) |

Not seen: the browser's own reload losing the column (chromium kept it via the hash); if the
report was Safari's, it isn't reproduced here.
