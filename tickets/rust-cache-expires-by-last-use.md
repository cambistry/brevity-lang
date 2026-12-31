---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/commit/f6864ddbd5944c7d2c65eaea5b8c8518cf973505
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

## Done

- **Last use recorded:** an entry's `.meta` mtime, renewed on every hit: `buildOrCached`'s
  (`renewRustEntry`, `__tests__/rust-cache.js`) and wire's `fetchKept`, and `keep` of a key already
  kept (wire/kept_builds.mjs). The `.meta`, not the binary: a kept binary is linked into every
  root's build (`plover-callback-on-rust-times-out-under-the-full-run`), and its mtime is theirs.
- **The sweep** (`sweepRustCache`) also removes an entry unused for `RUST_CACHE_DAYS`, 7, or
  `BREVITY_RUST_CACHE_DAYS`: whatever made it, one with no test file recorded too, which was kept
  for ever. Today's rule stays (its test gone, or changed after it). One rule for the tests' entries
  and wire's kept binaries, in the one cache. No size cap.
- **Tests** (`__tests__/wire/build/build.test.js`): an entry used within the age is kept and one
  unused past it goes; a hit renews one past it, which the sweep then keeps.
- `__tests__/rust-cache.js`'s header and `memory/testing.md`'s Rust lines say the rule as it is.

### Probed

| Check | Result |
|---|---|
| a rust test run twice (`body_waits_on_new`), its entry's `.meta` | 19:33:32, then 19:33:35: renewed by the hit |
| the renewal test with `fetchKept`'s renewal taken out | fails: 0 entries left of 4 |
| the main checkout's cache today | 1750 entries, none unused over 7 days: the first sweep removes nothing |
