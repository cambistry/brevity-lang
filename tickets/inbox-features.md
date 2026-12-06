---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/7205802203da157bc507615920be188beb811d4b
---
# Inbox features

Now that Inbox does not have a list file we need a couple changes:

1) this should be represented in the columns file list. I propose * instead of the slug "inbox", with Inbox as the second column name.
2) Inbox tickets are auto-ordered, so up and down arrows and vertical dragging should not work. Only left-right-horizontal.

## Done (on t/inbox-features)

- `*` in the columns file names Inbox (bv board and `board.mjs`, whose `--print` the scripts use).
  A line `inbox Inbox` still names it too: `inbox` is its status.
- A card carried in Inbox doesn't move up or down (arrows, page keys, home, end: "Inbox is ordered
  by date"); one carried into it, by keys, `m`/`j` or the mouse, takes the row its date gives it.
- Once it lands: `.kanban/columns` (and kulakanban's) can write `*       Inbox` for `inbox   Inbox`.
  Not before: today's board would show a column named `*`.
