---
created: 2026-12-31
branch: t/fix-a-removed-element-s-holes-keep-their-subscriptions
---
# Fix: a removed element's holes keep their subscriptions

Found building the web board's cards (notes/web-board-rewrite-2026-12-31.md).

Problem: a list of elements, each with a hole reading its actor's cell, shown by `{ over(rows) (r Row) -> r.view() }`. Writing `rows` from 3 rows to 1 sends no `$unsub` for the two removed elements' holes: the page keeps replaying them on every write. With 1000 rows removed and 500 shown, one change replays 1500.

Expect: an element taken off the page (a slot's list rewritten, an element replaced or removed) ends its holes' subscriptions with `$unsub`, so only the elements on the page are told of changes.
