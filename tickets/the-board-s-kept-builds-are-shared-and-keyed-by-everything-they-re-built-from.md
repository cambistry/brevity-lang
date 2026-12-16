---
created: 2026-12-15
---
# The board's kept builds are shared, and keyed by everything they're built from

Follow-up of `the-suite-compiles-the-bv-board-on-every-target`, from its review (the user's
spec, 2026-12-15).

That ticket keeps the board's builds in the worktree (`kanban/bv/__tests__/.opre-build`) and
reuses a binary while the hash of its generated code matches its `<binary>.from` record
(`opre/built_from.mjs`). Two gaps:

- **A binary's record covers its generated code only.** `rust/Cargo.toml` (dependencies,
  features: e.g. `arbitrary_precision`) and the toolchain change the binary too. A manifest change
  with a `src/` change that leaves the code alone rebuilt on `main` (the compiler's hash moved)
  and reuses the old binary on that branch; `compileBinaries` copies a changed manifest only when
  it has something to build.
- **Each new worktree builds the board cold** (rust about 342 s, erlang 31 s), so every compiler
  ticket's readying pays it once.

Want:
- **Content-addressed and shared across worktrees,** as `rust/cache` is, preferably by using it:
  a binary keyed by its generated code, the crate manifest and the toolchain (`rustc --version`;
  erlang's by its code and the OTP release), and swept as `rust/cache` is (by mtime). A new
  ticket worktree reuses every board file its code hasn't changed. Kept outside the worktree,
  under the one-test-at-a-time lock (memory/testing.md); no second cache with its own expiry.
- Tests: a manifest change rebuilds a binary whose code is unchanged; a second worktree (or root)
  with the same code builds nothing; the sweep removes an entry past its age.
- Measured against the board: a fresh worktree's `test:board`, before and after.
