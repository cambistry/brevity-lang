---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-construction-in-a-file-level-construction-s-args-doesn-t-build
---
# Rust: a construction in a file-level construction's args doesn't build

Found on `fix-an-instance-s-cell-read-through-a-reference-gives-null`.

```brevity
Peer = *(@name: Text) -> { @hi = { name } }
Link = *(peer Peer) -> { @name = { peer.name } }
l = Link(Peer(name: "p"))
@n = { l.name() }
```

rustc: `cannot borrow 'actor.peer_instances' as mutable more than once at a time`, and the same
for `actor`: `actor.spawn_link_instance(&json!([bv_val({ … actor.peer_instances.insert(…);
actor.child_peer_init_at(…) … })]))` builds the inner instance inside the outer call's args.
Binding it first (`p = Peer(name: "p")`, `l = Link(p)`) builds. Js and erlang run it.

Tests: the case above on js, erlang and rust.

## Blocked

Readying waits on the user (2026-12-08): `review.mjs` brings `main` up to `origin/main`, and the
main checkout's uncommitted edit to `notes/tuple-is-a-form-2026-12-07.md` overlaps what
`origin/main` changed there (ec083d8a). Commit, merge or discard that edit.

Done, on `t/rust-a-construction-in-a-file-level-construction-s-args-doesn-t-build`: committed,
full suite green (19620, opre 87). Next: `node kanban/review.mjs
rust-a-construction-in-a-file-level-construction-s-args-doesn-t-build --test "npm run test"`.
