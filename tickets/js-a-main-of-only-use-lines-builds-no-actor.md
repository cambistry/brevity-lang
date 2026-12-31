---
created: 2026-12-16
---
# Fix: js: a main of only `use` lines builds no actor

Found probing `erlang-and-rust-a-file-actor-s-init-read-of-another-of-its-app-s-actors-fails`.

Problem, on `main`:

```
\ __main__.bv
use M = "/model/m"
```

```
\ model/m.bv
n *Integer = 7

@n = () -> n
```

On js, `start` throws `Cannot read properties of undefined (reading 'create')` (opre/host.mjs, in
`exist`): `__main__.bv`'s `build.mjs` is empty, with no default export. Erlang and rust run it, and
`/model/m`'s `n` replies 7. With any handler added to `__main__.bv`, js runs it too.

Expect: js runs it as written, as erlang and rust do.

## Done (2026-12-31)

On `t/the-targets-agree`, 3d6bce172. The js codegen (`src/codegen/javascript/classes.js`, `active`) kept
only actors with something in them, so a file actor of `use` lines alone wrote an empty `build.mjs`. The
file's actor is always kept, as erlang and rust do. An empty file has no actor on any target (all three
write nothing), unchanged. Test: `__tests__/wire/use_only`, the app above, `/model/m`'s `n` replying 7 on
js, erlang and rust; on js it fails without the fix, with the ticket's error.

### Probed

| What | Before | After |
|---|---|---|
| js build of `use M = "/model/m"` alone | 0 bytes | 99070 bytes (with a handler added: 99175) |
| js / erlang / rust build of an empty file | 0 / 0 / 0 bytes | unchanged |
| `wire/use_only` | js fails (`reading 'create'`), erlang and rust pass | 3 passed |
| js project | | 5134 passed |
