---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/6fa5fb28868f4be916098b696f39b0e8c956a17a
---
# Fix: one path under two aliases loses its document for the second

Found in `consolidate-runtime-test-fixtures-phase-2-hand-merge`. A file that uses one path under two
names, `use Svc = "./svc"` and `use :Counter = "./svc"`, with the path's document given through
`options.remotes`, gets "has no type" for the second: `src/validate.js` maps each path to a single
alias (`pathToAlias`).

Want: either both aliases read the one document, or a second alias for a path is a clear compile
error that says so. Decide which, then a test on every target.

## Decision (2026-12-01, the user)

Every alias of a path reads the path's one document: `Svc.f()` and `Counter()` both check against it.
