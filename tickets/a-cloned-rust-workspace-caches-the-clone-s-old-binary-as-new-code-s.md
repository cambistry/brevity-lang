---
created: 2026-12-28
blocked: paused
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-cloned-rust-workspace-caches-the-clone-s-old-binary-as-new-code-s
---
# Fix: a cloned rust workspace caches the clone's old binary as new code's

Problem (the wrong binary cached is real; the cause given here was found not to hold, see Blocked):
the rust runner makes a new workspace as an APFS clone of `w1` (src/codegen/rust/index.js `setup`,
`cp -cR`). The clone keeps `w1`'s cargo dep-info: `target/debug/brevity-actor.d` and the crate's
fingerprint name `.cache/rust/w1/src/main.rs` as its source. `buildOrCached`
(`__tests__/rust-cache.js`) writes the new `main.rs` in the clone and runs `cargo build`; cargo
checks `w1`'s source, finds it unchanged, and builds nothing. The clone's old binary (whatever `w1`
last built) is then copied into the cache under the new code's hash, and every later run of that
code, from any workspace, gets it. The cache is never flushed, so the entry stays wrong.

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
