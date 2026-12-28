---
created: 2026-12-28
---
# A cloned rust workspace caches the clone's old binary as new code's

The rust runner makes a new workspace as an APFS clone of `w1` (src/codegen/rust/index.js
`setup`, `cp -cR`). The clone keeps `w1`'s cargo dep-info: `target/debug/brevity-actor.d` and the
crate's fingerprint name `.cache/rust/w1/src/main.rs` as its source. `buildOrCached`
(`__tests__/rust-cache.js`) writes the new `main.rs` in the clone and runs `cargo build`; cargo
checks `w1`'s source, finds it unchanged, and builds nothing. The clone's old binary (whatever
`w1` last built) is then copied into the cache under the new code's hash, and every later run of
that code, from any workspace, gets it. The cache is never flushed, so the entry stays wrong.

Seen: a hand probe (`workerId: 'probe'`, then `'probeslot'`) of `@one = { return 1 }` answers
`ex: {one: 'unhandled'}`; its workspace's `main.rs` has no `one`, and its binary dates from
before the probe. Of the workspaces on this machine, five `wprobe-*`/`wprobeslot-*` still name
`w1/src/main.rs`; `w2`–`w7` name their own, so each was exposed only on its first build after
cloning (2026-12-24).

Reach: every rust probe a review or self-review ran in a fresh probe workspace may have run
another program (the memory/testing.md "`unhandled` from code that works by hand" symptom); a
test worker's first build after cloning, on any machine.

## Work

- A clone drops the crate's own build state (`target/debug/brevity-actor*`, its
  `.fingerprint/brevity-actor-*`, `deps/brevity_actor-*`, `incremental/brevity_actor-*`), keeping
  the dependencies'; or the build is forced for the crate (`touch` alone won't do: cargo reads the
  dep-info's path).
- A cached entry is checked against its code: the binary carries its code's hash (a const it
  prints on a flag, or the `.meta`), and `buildOrCached` refuses a binary whose hash isn't the
  key's, never caching it.
- The entries already poisoned found and removed (the user's to confirm before deleting): each
  entry run against its hash once the check exists.
- A test: a fresh workspace's first build of new code runs that code.
