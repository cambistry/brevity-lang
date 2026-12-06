---
created: 2026-12-06
---
# board search / should match on both visible title and slug

## Blocked (2026-12-06): what search missed?

Not reproduced. The bv board's filter (model/tickets.bv `Column.matching`, through `Tickets.shown`)
matches a card when `slug + " " + title`, lower-cased, holds every word typed: a word only in the
slug, only in the title, or one from each all match (probed: a ticket `gamma-ray` titled
`Zed / Café rocks` matched `gamma`, `zed`, `gamma zed`, `ray rocks`, `zed / café`). board.mjs and
kulakanban's copy match the same way.

Before eae1db4a (2026-12-04) the view matched against `titleOf(slug)`, the slug until a card's
title was read, and only cards in a column's window were read: a title-only word missed cards
off-screen. A board started before that landed still behaves so.

Question: what was typed, and which card was missed (or shown wrongly)? If it was a board started
before eae1db4a, this is done (Won't Do or Done, your call). Nothing on the branch yet.
