---
created: 2026-12-27
---
# Fix: the JS board loses its column and scroll on a refresh

Reported by the user (2026-12-27).

Problem: refreshing site/board-js/ (https://cambistry.github.io/brevity-lang/board-js/)
jumps to Inbox, the first column.

Expect: it stays on the column it was showing, scrolled where it was. A reload (the browser's, or
the page's ↻) opens on the same column, with that column's scroll position; a ticket open at the
reload stays open. The column is likely kept in the URL's hash and the scroll in `sessionStorage`
(or the hash); a first visit with neither opens on WIP, as it does today.
