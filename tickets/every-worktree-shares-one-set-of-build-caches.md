---
created: 2026-12-23
---
# Every worktree should share one set of build caches

Today: `rust/cache` (the rust tests' binaries, `__tests__/rust-cache.js:95`, and plover's kept builds, `plover/kept_builds.mjs:15`) is found from the checkout the code runs in. A ticket worktree shares the main checkout's only through a symlink that `kanban/branch.mjs:79` (and `.claude/commands/work.md:84`) makes when the worktree is created; `.gitignore` spells `rust/cache` without a trailing slash for it. A worktree made any other way (e.g. the detached `.worktrees/zz-base-main`) has no link, and a rust run there makes a cold cache of its own (`mkdirSync`, `rust-cache.js:96`).

Today: the cargo workspaces `rust/w1…w7`, `rust/wprobe`, `rust/wshapes` (about 950 MB a checkout, `src/codegen/rust/index.js:92`) and `erlang/w*` (`src/codegen/erlang/index.js:52`) are per checkout: each new worktree starts with cold `cargo build`s and its own copy on disk (see the disk-space hang, memory/testing.md, 2026-12-18).

Want: one place resolves the shared root, from code rather than by link (the main checkout via `git rev-parse --git-common-dir`, or a machine-wide directory), and the rust cache, plover's kept builds and the `w{N}` workspaces all live under it, whatever worktree runs. The symlink step goes from `branch.mjs` and `work.md`, and `.gitignore`'s `rust/cache` comment with it.

Safety: the `w{N}` workspaces can be shared because every jest run holds the machine-wide test lock (`__tests__/test_lock.js`), which exists to guard them. `report:shapes` runs outside the lock in `wshapes` (`scripts/reply_shape_report.mjs:15`): it takes the lock, or keeps a workspace per checkout.

Decide: the root, the main checkout or `~/.cache/brevity/` (where the test lock lives). Default: the main checkout, where the cache is today, so nothing needs moving.

Done when: a rust test run in a fresh worktree made by plain `git worktree add` hits the main checkout's cache and workspaces, no worktree holds its own `rust/cache` or `rust/w*`, and existing worktrees' leftover copies are reported for deletion (not deleted unasked).
