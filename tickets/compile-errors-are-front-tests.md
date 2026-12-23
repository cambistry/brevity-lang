---
created: 2026-12-22
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/compile-errors-are-front-tests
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

## Done

- **Moved:** 1453 compile-error assertions from 180 shared test files (and 2 dom files) to
  `__tests__/front/<same path>`, under the same `describe` titles, `compileSource` read as
  `compileTree`, with the comments, imports and declarations (top-level or a `describe`'s) they
  read. An `it` whose every statement is a compile error (or binds what they read), `it.each`
  included, moved whole; a `describe` all of whose tests moved went whole. An `it` that also checks
  a source compiles (`.not.toThrow()`) kept that part and gave its errors to an `it` of the same
  title in `front` (37). Imports and declarations left unused were removed. The dom files'
  front copies lost `.dom` (no DOM needed); `.fs` kept.
- **Conserved, checked:** every `toThrow` assertion of the changed files on `main` (1545) is in the
  tree, text for text; every test title is (4756 on `main`, 4793 now).
- **Stayed, named:** the six refusals a codegen decides, filed as
  `codegen-s-refusals-are-the-front-end-s` (To Do): a cycle of param defaults
  (`param_defaults.js`, called by codegen) ×2; a declared actor or class as a value with no
  `fileName` (`codegen/wire_labels.js`) ×2; `<-` to a non-ref (js and rust codegen, each its own)
  ×2. The reply-shape matrix's refusals (`types/reply_shape_runs.test.js`, `target` passed) stay
  with the matrix, under `retire-the-reply-shape-matrix-for-targeted-tests`. No capability-lack
  refusal was among them.
- `front` holds 1588 tests (14 on `main`).

### Probed

A test-only branch: no compiler or codegen file changes, so generated code is `main`'s on every
target.

| Run | front | js, erlang, rust, browser, dom (changed files) |
|---|---|---|
| this branch | 182 suites, 1588 passed | 711 suites, 13488 passed |

Each moved assertion was classified first by compiling its source to the tree, with and without
flattening (1289 of the literal sources refused in `front` with the expected error both ways;
6 didn't, above).
