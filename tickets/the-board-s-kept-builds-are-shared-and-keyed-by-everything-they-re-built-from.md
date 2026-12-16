---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-board-s-kept-builds-are-shared-and-keyed-by-everything-they-re-built-from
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

## Done

- **Kept in `rust/cache`, swept by its sweep** (`opre/kept_builds.mjs`). Each binary opre builds
  (erlang's beam, rust's executable) is kept there as `<key>` with a `<key>.meta` in the rust
  tests' format (`{ testFile, createdAt }`), so `sweepRustCache` sweeps it; no second cache, no
  expiry of its own. The key: the generated code, the target and the toolchain. Rust's toolchain
  is `rustc -vV`, `rust/Cargo.toml` and `rust/Cargo.lock` (the workspace builds on both now, the
  lockfile copied in too), and the `release` profile. Erlang's is the OTP release and its
  compiler's version. A binary beside its build records its key (`<binary>.from`). A build takes
  a binary beside it whose key matches, else a kept one (cloned into place), else builds it and
  keeps it.
- **Provenance:** the test that built it (as a rust test's entry has), or outside a test the
  `.bv` file it's built from, mapped into the checkout the cache belongs to. A worktree's entries
  name `kanban/bv/__tests__/print.test.js` in the main checkout: they outlive the worktree, and
  are swept once that file changes there after them. "Swept by age" is this sweep's rule: an
  entry older than the file that made it goes.
- **Tests** (`__tests__/opre/build/build.test.js`, erlang, each with its own kept folder):
  another root with the same code builds nothing, and the kept beam is put in place; another
  toolchain rebuilds every binary whose code is unchanged; rust's toolchain follows its manifest
  (an edited copy of `Cargo.toml` gives another); the sweep keeps an entry whose test hasn't
  changed and removes it once the test has. The earlier ones (another compiler, a stopped binary
  step) keep passing.
- `build(app, { toolchain, kept })` take stand-ins, as `compiler` does.

### Cost

| `npm run test:board` | the print test | the whole run |
|---|---|---|
| fresh worktree, nothing kept (as on `main`) | 372 s | 7 m 04 s |
| fresh worktree, the board's binaries kept | 89 s (25 s run alone; 2.6 s warm) | 1 m 47 s |

What's left in a fresh worktree is codegen of the 11 files on each target under jest, not
binaries: a fresh build of the board outside jest is 3.3 s js, 2.3 s erlang, 2.2 s rust, none
built.

### Probed

| Shape | `main` | branch |
|---|---|---|
| fresh root, board unchanged: erlang | builds 11 | builds 0 (kept) |
| fresh root, board unchanged: rust | builds 11 (~342 s) | builds 0 (kept) |
| another compiler, same code (erlang) | builds 0 | builds 0 |
| another toolchain, same code (erlang, stand-in) | builds 0: the stale binary runs | builds every one |
| `Cargo.toml` edited (rust's toolchain) | not in its record | another key |
| binary step stopped, then rebuilt (erlang) | rebuilds it | rebuilds it |
| entry's test changed after it | n/a | swept |
| built outside a test (erlang, a temp root) | n/a | provenance: its `.bv` file |

Not probed: a real `rustc` upgrade or a real `Cargo.toml` edit through a full rust build (the
key's inputs are tested, the 6-minute rebuild isn't run); two processes keeping one key at once
(each copy is written under its own name and renamed into place, as `buildOrCached` does).
