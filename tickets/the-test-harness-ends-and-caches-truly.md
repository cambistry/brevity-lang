---
created: 2026-12-29
children: the-board-s-tests-hang-when-the-board-fails-to-build, plover-callback-on-rust-times-out-under-the-full-run, rust-cache-expires-by-last-use, a-cloned-rust-workspace-caches-the-clone-s-old-binary-as-new-code-s
commit: https://github.com/cambistry/brevity-lang/commit/f6864ddbd5944c7d2c65eaea5b8c8518cf973505
---
# The test harness should end its runs and cache truly

Today: the board's tests hang when the board fails to build, a board test leaves its jest worker running, Plover's rust callback test times out under the full run, `rust/cache` never ages out, and a cloned rust workspace caches an old binary.

Expect: every run ends, its workers with it, no test fails by load alone, and the rust cache holds only right binaries, expiring by last use.

## Order

`a-cloned-rust-workspace-caches-the-clone-s-old-binary-as-new-code-s` is blocked (its stated cause didn't hold) and has a branch of its own: it goes last.

- `the-board-s-tests-hang-when-the-board-fails-to-build`
- `plover-callback-on-rust-times-out-under-the-full-run`
- `rust-cache-expires-by-last-use`
- `a-cloned-rust-workspace-caches-the-clone-s-old-binary-as-new-code-s`

`a-board-test-leaves-its-jest-worker-running` merged into `the-board-s-tests-hang-when-the-board-fails-to-build` (2026-12-29).
