---
created: 2026-12-23
assigned: christohersmbp3
commit: https://github.com/cambistry/brevity-lang/compare/main...t/every-worktree-shares-one-set-of-build-caches
---
# Every worktree should share one set of build caches

Today: `rust/cache` (the rust tests' binaries, `__tests__/rust-cache.js:95`, and plover's kept builds, `plover/kept_builds.mjs:15`) is found from the checkout the code runs in. A ticket worktree shares the main checkout's only through a symlink that `kanban/branch.mjs:79` (and `.claude/commands/work.md:84`) makes when the worktree is created; `.gitignore` spells `rust/cache` without a trailing slash for it. A worktree made any other way (e.g. the detached `.worktrees/zz-base-main`) has no link, and a rust run there makes a cold cache of its own (`mkdirSync`, `rust-cache.js:96`).

Today: the cargo workspaces `rust/w1…w7`, `rust/wprobe`, `rust/wshapes` (about 950 MB a checkout, `src/codegen/rust/index.js:92`) and `erlang/w*` (`src/codegen/erlang/index.js:52`) are per checkout: each new worktree starts with cold `cargo build`s and its own copy on disk (see the disk-space hang, memory/testing.md, 2026-12-18).

Want: one place resolves the shared root, from code rather than by link: an untracked, gitignored `.cache/` in the main checkout, found from any worktree via `git rev-parse --git-common-dir`. The rust cache, plover's kept builds and the `w{N}` workspaces (rust and erlang) all live under it, whatever worktree runs. The symlink step goes from `branch.mjs` and `work.md`, and `.gitignore`'s `rust/cache` comment with it.

Safety: the `w{N}` workspaces can be shared because every jest run holds the machine-wide test lock (`__tests__/test_lock.js`), which exists to guard them. `report:shapes` runs outside the lock in `wshapes` (`scripts/reply_shape_report.mjs:15`): it takes the lock, or keeps a workspace per checkout.

Done when: a rust test run in a fresh worktree made by plain `git worktree add` uses the main checkout's `.cache/`, no worktree holds its own `rust/cache` or `rust/w*`, and existing worktrees' leftover copies are reported for deletion (not deleted unasked).

## Done (2026-12-23)

- `src/build_root.js`, the one place: `BUILD_ROOT` is the main checkout's `.cache/`, the main
  checkout found from `git rev-parse --git-common-dir` (outside a git checkout, a copy's own
  `.cache/`). `RUST_CACHE` is `.cache/rust/cache`; `workspaceOf(target, id)` is
  `.cache/<target>/w<id>`.
- Read from there: the rust tests' cache (`__tests__/rust-cache.js`), plover's kept builds
  (`plover/kept_builds.mjs`, an entry's provenance in the checkout its cache is in, three levels
  above `.cache/rust/cache`; its test's stand-in cache moved to that layout), both runners'
  workspaces (`src/codegen/rust/index.js`, `src/codegen/erlang/index.js`) and `report:shapes`.
- **Decision (a default, the ticket's second option):** a jest worker's workspace (a numeric id)
  is every checkout's, guarded by the test lock. A runner outside jest takes no lock (a review's
  probe, `report:shapes`), so its workspace is its checkout's own, in the shared root, named for
  it (`wprobe-<8 hex of the checkout's path>`). The report doesn't take the lock.
- A new rust workspace starts as a clone of `w1` (APFS copy-on-write), in the runner, for every
  id. The report's own copy step is gone.
- Erlang's router is copied into its workspace and compiled when its source differs, as the
  runtime is. Before, the check was by mtime, so another checkout's router could have been taken
  for this one's.
- Gone: the `rust/cache` link, the `rust/w*` clones and the `rust/src/main.rs` copy, from
  `kanban/branch.mjs` and `.claude/commands/work.md`; the same steps in `land-all.md`,
  `review.md` and `memory/ticket_worktrees.md`. In `.gitignore`, `rust/w*/`, `rust/cache` (and
  its comment) and `erlang/w*/` give way to `.cache/`. `memory/testing.md` names `.cache`.
- `npm run builds:leftovers` (`scripts/build_leftovers.mjs`) lists for deletion, and deletes
  nothing: each checkout's own `rust/cache`, `rust/w*` and `erlang/w*`, and any `.cache/`
  workspace named for a checkout that's gone. Run here, it lists the main checkout's copies
  (2.5 GB cache, 7 × ~100 MB workspaces; apparent sizes, clones share blocks), six worktrees'
  and three other sessions' scratch trees.
- Test: `__tests__/infra/build_root.test.js` builds a repo of its own: the root from its main
  checkout and from a plain `git worktree add` worktree, a worker's workspace shared and a probe's
  per checkout, and a copy outside git with its own root.
- Readying: the full suite passed every target project (1,816 suites, 36,517 tests); plover's
  `build.test.js` failed on provenance (fixed above), so plover and the board ran again.
- Seeded once on this station (not by code): the main checkout's `rust/cache` and `rust/w*`,
  `erlang/w*` cloned into its `.cache/`, so the first run isn't cold. `main`'s own copies stay
  until this lands; then `builds:leftovers` lists them. The other station has no `.cache/` until
  its first run (cold dependency builds), or the same clone.

### Probed

| Shape | Result |
|---|---|
| a worktree made by plain `git worktree add --detach`, only `node_modules` linked: `self_as` on rust and erlang | 46 pass; built in the main checkout's `.cache/rust/w*`, `.cache/erlang/w*`; no `rust/cache`, `rust/w*` or `erlang/` in the worktree |
| a probe runner (`workerId: 'probe'`) from the ticket's worktree, rust and erlang | `.cache/{rust,erlang}/wprobe-63eb3dcd`, rust seeded from `w1`; `{ op: { f: 4 }, ty: 'Integer' }` replies `re: 5, ty: 'Integer'` on both; the same probe on `main`'s code replies alike |
| `npm run builds:leftovers` | lists the copies above, deletes nothing |

Not probed: `report:shapes` end to end (it uses the runners' setup, probed above), and the other
station.

## Sent back from review (2026-12-23)

The branch's `.gitignore` replaces `rust/w*/`, `rust/cache` and `erlang/w*/` with `.cache/`,
but nothing deletes the copies those patterns covered, so they stop being ignored:

| `git ls-files --others` in the main checkout | `main` | branch's `.gitignore` |
|---|---|---|
| `rust/cache/` (2.5 GB), `rust/w1/`…`rust/w7/` | ignored | untracked |

Three ticket worktrees hold 15 such entries each (the `rust/cache` link, `rust/w*` clones,
`erlang/w*`): `a-group-s-address-from-outside-is-unhandled`,
`a-nullable-value-bound-to-a-non-null-type-is-unchecked` and
`rust-a-call-in-a-lambda-on-an-actor-replied-through-anything-goes-out-on-the-wire`. `land.mjs`
runs `git add -A -- .` in the ticket's worktree after rebasing onto `main`. Once this is on `main`,
landing any of those three commits the link and the cloned cargo workspaces. In the main checkout,
a `git add -A` would stage 2.5 GB.

Before readying again:
1. Keep `rust/cache`, `rust/w*/` and `erlang/w*/` in `.gitignore`, beside `.cache/`, commented as
   leftovers that `builds:leftovers` lists.
2. Check that `git ls-files --others --exclude-standard rust erlang` shows nothing in the main
   checkout, and nothing in a worktree made by the old `ensureWorktree`.
3. Ready it again. Only `.gitignore` changes, so tests aren't needed: `--test true`.

### Answered (2026-12-23)

1. `.gitignore` keeps `rust/cache`, `rust/w*/` and `erlang/w*/` beside `.cache/`, commented as a
   checkout's own copies that `builds:leftovers` lists for deletion.
2. `git ls-files --others` against the branch's `.gitignore`: nothing under `rust/` or `erlang/` in
   the main checkout, nor in `a-group-s-address-from-outside-is-unhandled`,
   `a-nullable-value-bound-to-a-non-null-type-is-unchecked` and
   `rust-a-call-in-a-lambda-on-an-actor-replied-through-anything-goes-out-on-the-wire` (made by the
   old `ensureWorktree`). The same check against `.cache/` alone lists `rust/cache`, `rust/w1…`.
3. Readied with `--test true`: only `.gitignore` changed.
