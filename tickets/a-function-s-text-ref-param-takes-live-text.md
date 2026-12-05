---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/c0f665f00c21aa4eab12a267ef2a0a08550dc29b
---
# A function's `&Text` param takes live text

From `live-text-as-a-value`, which lands live text as a class's `&Text` param, a function's
reply and a join, and refuses it at a function's `&` param (`notes/live-text-holes-2026-12-05.md`).

A function's `&` param holds a granted address (src/entry_grants.js): each read of it is a
`$get` to that address. A live string is a hole closure, whose address answers `$sub` (first
reply, then replays) and a call, but not `$get`: js answers `$get` only for cells
(`#_readableNames`), erlang has `$get` clauses per readable entry (`genGetClauses`), rust
`bv_get_key`.

Want: `show = (t &Text) -> { … t … }` called with a live string (written in place, by name,
or a function's reply) reads its value at each read of `t`.
- The call site passes the hole's address, tagged `&Text`, and marks the callee as taking
  addresses (as a grant does).
- A hole answers `$get` with its value, on js, erlang and rust, at the address the hole has
  where it's written (`:f:@0`), as it answers `$sub` there.

Tests, on js, erlang and rust: a read in the function gives the value now; a function that only
reads it is called twice around a write and sees each value.
