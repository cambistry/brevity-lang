---
created: 2026-12-29
children: the-board-s-escaped-check-reads-its-configured-remote, the-bv-board-s-print-ends-1-when-it-can-t-read, the-js-board-keeps-its-column-and-scroll-on-a-refresh
---
# The board should read and show what is there

Today: the bv board's escaped check reads `origin` not its remote, its `--print` never ends on a failed read and crashes on a `.kanban` with no lists, and the JS board loses its column and scroll on a refresh.

Expect: each fixed, tested by `npm run test:board`.

## Order

- `the-board-s-escaped-check-reads-its-configured-remote`
- `the-bv-board-s-print-ends-1-when-it-can-t-read`
- `the-js-board-keeps-its-column-and-scroll-on-a-refresh`

`the-board-crashes-printing-a-kanban-with-no-lists` merged into `the-bv-board-s-print-ends-1-when-it-can-t-read` (2026-12-29).
