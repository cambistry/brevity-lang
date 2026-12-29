---
created: 2026-12-15
---
# `rust/cache` should expire by last use

Follow-up of `the-board-s-kept-builds-are-shared-and-keyed-by-everything-they-re-built-from`, from
its review (2026-12-15).

Today: `sweepRustCache` (`__tests__/rust-cache.js`) removes an entry only when the test file that
made it is gone or changed after it. A compiler change gives every affected fixture a new key, and
the old binaries stay until the test file itself is edited; the file's header says they age out, and
nothing ages them. On one station (2026-12-15): 5335 entries, 9.2 GB, about 1.8 MB each, all from
the last two weeks. opre's kept binaries (`opre/kept_builds.mjs`, the board's on every target) live
there too, swept the same way, and add about 11 a compiler change that moves the board's code.

Expect:
- An entry's `.meta` records its last use, updated on every hit (`buildOrCached`'s and
  `fetchKept`'s), cheaply (an mtime touch is enough).
- The sweep also removes entries unused for a set age (e.g. 7 days), and may cap the cache's size
  by least recent use; today's rule stays.
- One rule for the tests' entries and opre's alike; no second cache.
- Tests: an entry used within the age is kept, one unused past it goes, a hit renews it.
- `memory/testing.md`'s Rust line and the header of `__tests__/rust-cache.js` describe the rule
  as it is.
