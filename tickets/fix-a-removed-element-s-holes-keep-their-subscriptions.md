---
created: 2026-12-31
branch: t/fix-a-removed-element-s-holes-keep-their-subscriptions
---
# Fix: a removed element's holes keep their subscriptions

Found building the web board's cards (notes/web-board-rewrite-2026-12-31.md).

Problem: a list of elements, each with a hole reading its actor's cell, shown by `{ over(rows) (r Row) -> r.view() }`. Writing `rows` from 3 rows to 1 sends no `$unsub` for the two removed elements' holes: the page keeps replaying them on every write. With 1000 rows removed and 500 shown, one change replays 1500.

Expect: an element taken off the page (a slot's list rewritten, an element replaced or removed) ends its holes' subscriptions with `$unsub`, so only the elements on the page are told of changes.

## Done

- **Where:** the page's HTML host (`src/codegen/browser/runtime.js`) subscribes to each hole of an element as the element is made (a child `#<…>`, an attribute's, a live value's part), keeping each in the element's `elemSubs` by its id. Nothing ended one.
- **Fix,** as notes/reactive-dom-lifecycle-2026-04-13.md recommends: one `MutationObserver` on the document.
  - A node removed that is off the page when it's seen: each hole of each element under it sends `$unsub` (its id, its `to`, `fr` the element) and is marked ended.
  - A node added that is on the page: each ended one is subscribed to again, with a new id.
  - A node moved in one go is on the page when it's seen, and keeps its subscriptions.
  - A reply to an ended one is dropped.
  - The three places that subscribed are one `holeSub`, which keeps the hole's `to` for its `$unsub`.
  - An actor ends a subscription on `$unsub` already, with what it opened to answer it, so the rows' replays stop there.
- **Test:** `__tests__/browser/holes_off_the_page.dom.test.js`, four cases, each its own page (`npm run test` shuffles a file's tests), `pub` standing in for the holes' actor: made and on the page; taken off; put back on, a reply to an ended one dropped; moved into a `<ul>` and that taken off. 3 of the 4 fail on `main`. Three shuffled runs pass.

### Probed (dom, main | branch)

| step | main | branch |
|---|---|---|
| `$new` of an `<li>` with a child hole and a `title` hole | two `$sub`s | two `$sub`s |
| `append!` to the body, a reply | the text shown | the same |
| `remove!` | nothing sent | `$unsub` of each |
| `append!` again | nothing sent | a `$sub` of each, new ids; a reply to an old id dropped |
| moved into a `<ul>` on the page | nothing sent | nothing sent |
| the `<ul>` taken off | nothing sent | `$unsub` of each |

## Sent back from review (2027-01-02)

The behaviour is right. A probe answered a `<ul>` slot hole with 3 `<li>`s (each with a `title` hole), then rewrote it to 1: the branch sends `$unsub` for `_sub_3` and `_sub_4` (`HTML:li:2`, `:3`), and main sends nothing. `replace_with!` on `li:1` sends `$unsub _sub_2` on the branch, and nothing on main. But the ticket's headline case ("a slot's list rewritten") and "an element replaced" have no test: the four dom cases cover only `remove!`, re-append, and a parent taken off.

Before readying again:
1. A dom test of a slot's list rewritten to fewer elements: each dropped element's holes are unsubscribed.
2. A dom test of `replace_with!`: the replaced element's holes are unsubscribed.
