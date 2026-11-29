---
created: 2026-11-29
---
# Design: bracket access

From planning the queue (2026-11-29). The user: don't improvise core syntax. Waiting on this:
`dir-of-c-is-a-keyed-collection-of-files` and `board-bv-s-file-parts-should-use-file-and-dir-views`
(`tickets[slug]`). Related: `a-subscript-refuses-what-it-cannot-use` (today a subscript takes only
a literal number or text, and drops anything else).

To settle:
- **What a subscript holds:** a literal only, a name, or any expression.
- **What `x[k]` is on each kind of value:** a List, a Map (no Map type in tests yet), a Dir. On a
  Dir, proposed: a part, as a field is (`notes/type-view-chains-2026-11-29.md`), a typed address
  for the entry's File with no message sent.
- **Keys:** Integer on a List; Text on a Dir, read through its glob (`slug.md` as `slug`).
- **A missing key:** proposed `null`, so `lists[k] ?? []` works.
- **Writes:** `x[k] <- v` and `x[k]!(…)` by the chain rules: does an element need a `set`, or
  is an element write built into List, Map and Dir?
- **Through a view:** `ls.lines[1] <- "x"`, deferred in `notes/type-views-get-and-put-2026-11-28.md`.
- **Subscriptions:** `sub x[k]`, and how a Dir's listing is subscribed (`sub tickets.keys`).
