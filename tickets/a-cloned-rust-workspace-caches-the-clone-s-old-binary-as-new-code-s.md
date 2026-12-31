---
created: 2026-12-28
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-cloned-rust-workspace-caches-the-clone-s-old-binary-as-new-code-s
---
# Fix: a rust workspace's build can cache another code's binary as its own

Problem: a rust workspace's build can cache another code's binary under the new code's hash. Two
processes in one workspace make one: B writes its `main.rs` while A's `cargo build` runs, and A
copies B's binary into the cache under A's hash (`buildOrCached`, `__tests__/rust-cache.js`). Every
later run of A's code, from any workspace, gets B's program, and nothing checks an entry against
its code. (The cause first given, the clone's cargo state naming `w1`'s source, was found not to hold:
see Blocked.)

Seen: a hand probe (`workerId: 'probe'`, then `'probeslot'`) of `@one = { return 1 }` answers
`ex: {one: 'unhandled'}`; its workspace's `main.rs` has no `one`, and its binary dates from
before the probe. Of the workspaces on this machine, five `wprobe-*`/`wprobeslot-*` still name
`w1/src/main.rs`; `w2`–`w7` name their own, so each was exposed only on its first build after
cloning (2026-12-24).

Reach: every rust probe a review or self-review ran in a fresh probe workspace may have run
another program (the memory/testing.md "`unhandled` from code that works by hand" symptom); a
test worker's first build after cloning, on any machine.

## Work

Expect: a workspace's build of new code runs and caches that code's binary, never another's.

- A clone should drop the crate's own build state (`target/debug/brevity-actor*`, its
  `.fingerprint/brevity-actor-*`, `deps/brevity_actor-*`, `incremental/brevity_actor-*`), keeping
  the dependencies'; or the build is forced for the crate (`touch` alone won't do: cargo reads the
  dep-info's path).
- A cached entry should be checked against its code: the binary carries its code's hash (a const it
  prints on a flag, or the `.meta`), and `buildOrCached` refuses a binary whose hash isn't the
  key's, never caching it.
- The entries already poisoned found and removed (the user's to confirm before deleting): each
  entry run against its hash once the check exists.
- A test: a fresh workspace's first build of new code runs that code.

## Blocked (2026-12-28): paused, the user's word

Set aside for `retire-the-reply-shape-matrix-for-targeted-tests`. Its work is on `t/a-cloned-rust-workspace-caches-the-clone-s-old-binary-as-new-code-s`.

Found: the cause above doesn't hold. `w1` cloned by hand (`cp -cR`), a new `main.rs` written, then
`cargo build`: cargo rebuilt the binary, and its dep-info named the clone's own source. The seen
symptom ("its `main.rs` has no `one`") fits a cache hit, no `main.rs` written, on an entry poisoned
when it was made. Two processes in one workspace make one: B writes its `main.rs` while A builds,
and A caches B's binary under A's hash (memory/testing.md's "two at once poison the cache").

Done (uncommitted work is none; one WIP commit):
- `buildOrCached` appends a `#[used]` static `bv-code-hash:<hash>` to `main.rs`. After the
  build it reads the mark back (`markOf`), and a binary not of its code is refused, never cached.
- `withWorkspace`: a lock (`.build.lock`, the holder's pid) from the write to the copy. One whose
  holder is gone, or empty for 10s, is taken over. After the wait, a hit built meanwhile is used.
- The runner passes `built` and has `discard`; `helpers.js` `freshRunner`.
- `__tests__/infra/fresh_workspace.test.js`: a fresh workspace's first build runs its own code,
  on every target. It passes with and without the fix, since the clone isn't the cause: keep it
  as the clone's guard, or drop it.
- `__tests__/infra/rust_cache.test.js`: the mark, the refusal, a dead holder's lock. Red: its
  stand-in `cargo` runs in a workspace with no `Cargo.toml`, and the real cargo's lookup fails
  first. Write a `Cargo.toml` in its workspace, or call the stand-in by its path.

Next:
- That test green.
- `scripts/rust_cache_check.mjs`: each entry's mark against its name. Entries made before the mark
  carry none and can't be checked; deleting them is the user's call.
- Correct this ticket's cause in its head.

## Done

- **A binary carries its code's hash** (`#[used]` static `bv-code-hash:<hash>` appended to its
  `main.rs`); `buildOrCached` reads it back after the build (`markOf`), and a binary not of its
  code is refused, never cached: `internal: cargo in <ws> left a binary of code <h>, not of <h>`.
- **One build in a workspace at a time** (`withWorkspace`): a lock, `.build.lock` with its holder's
  pid, from the write of `main.rs` to the copy; one whose holder is gone, or empty for 10 s, is
  taken over; an entry built meanwhile is used. A hit renews the entry's last use
  (`rust-cache-expires-by-last-use`).
- **The entries already in the cache**: `npm run builds:check` (scripts/rust_cache_check.mjs) lists
  every marked entry whose mark isn't its name, and deletes nothing. Every entry today was built
  before the mark: 1750, none checkable. Removing them (or waiting for them to age out, 7 days
  unused) is the user's call.
- **Tests:** `__tests__/infra/rust_cache.test.js` (the mark, the refusal, a dead holder's lock),
  its stand-in `cargo` reached by the build's `env: process.env` (jest's per-file environment: the
  process's own PATH found the real cargo); `__tests__/infra/fresh_workspace.test.js` kept as the
  clone's guard, a fresh workspace's first build running its own code (`freshRunner`).

### Probed

| Check | Result |
|---|---|
| `rust_cache.test.js` before `env: process.env` | 3 failed: the real cargo, "could not find `Cargo.toml`" |
| after | 3 passed, on js, erlang, rust and browser |
| `npm run builds:check` on the main checkout's cache | 1750 entries, 0 marked, none another code's |
