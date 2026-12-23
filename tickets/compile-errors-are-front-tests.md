---
created: 2026-12-22
depends_on: the-front-test-project
assigned: Chriss-Mac-mini
---
# Compile errors are `front` tests

notes/front-end-tests-2026-12-22.md decision 5: a refusal is a front-end rule, tested once.

## Want

- Every compile-error test (`expect(() => compileSource(…)).toThrow(…)`) moved into `front`,
  compiling to the tree alone, as a block: they run on four projects today, one of them a Rust
  project.
- A refusal that only a target makes (a codegen's throw) is named, not moved: each is a rule decided
  in codegen, for the inventory's allowlist and a restructure ticket, or a capability a target lacks
  (memory/testing.md), which stays with that target.
- No test dropped: each moved keeps its source and its expected error.
