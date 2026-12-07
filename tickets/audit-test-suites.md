---
created: 2026-12-07
---
# Audit test suites for speed

Things have gotten really slow, and I don't think this is just because of the growth of the test suite.

First things to check is if new test files (in the last few weeks) follow the fixture pattern
of just one or a couple actual actor builds per test file.

Then, review optimizations that were made a few weeks ago, to see if they have gotten undermined.

We were running the full suite when warmed up in 2-3 minutes, and now it is at 15+.

## Findings (2026-12-07, Chriss-Mac-mini)

- **Measured here:** today's full runs (`npm run test`'s jest step: js, erlang, rust, dom) took
  145-160 s with the rust cache warm, and 300-360 s after a change to rust's codegen (every rust
  fixture's hash changes, so all are rebuilt). The board's tests add ~47 s, opre ~1.5 s. No run
  here came near 15 min. One of ~20 runs waited ~5 min on the machine-wide test lock (another
  session's run).
- **Fixtures:** 487 distinct runtime fixtures in 276 files (js); 8 files have 4, none more
  (`npm run test:fixtures`). Test files: 204 (2026-11-18) → 340 now, +67%.
- **Earlier optimizations, still in place:** erlang's shared precompiled runtime (`brevity_rt`)
  and router compiled once per worker dir; one shared Chromium; fixtures consolidated. But each
  test file starts its own erlang VM (runner setup per file), and workers are recycled over 512 MB
  (2026-11-24).
- **Largest controllable cost:** a cold rust cache. Any change to rust's runtime text rebuilds all
  ~490 fixtures. Erlang solved the same with a shared precompiled runtime module; rust could keep
  its runtime in a shared crate (or a fixed prelude excluded from the hash), so a fixture's build
  depends on its own code only.
