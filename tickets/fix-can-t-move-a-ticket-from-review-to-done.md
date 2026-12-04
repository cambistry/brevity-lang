---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/6c74105629419f0e5e77baca1efb5618b365f9b4
---
# Fix: can't move a ticket from review to done

A card moved from Review to Done lands in Done's list on disk, but the board shows it back in
Review.

## Cause

A move writes two lists (Done, then Review), and each change reaches Lists as its own push. Each
`keep!` (`kanban/bv/model/lists.bv`) read `kept`, waited on `Lines.slugs`, then wrote `kept`; the
two overlapped, and Done's (the long list, slowest) wrote back the `kept` it read, with Review's
old cards. A card is in the first column whose list holds it, and Review comes before Done.

Fix: `keep!` waits on everything first, then reads and writes `kept` with nothing between.
Found beside it: `a-lambda-s-captures-are-shared-by-overlapping-calls`.
