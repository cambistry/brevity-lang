---
created: 2026-12-16
---
# js: a main of only `use` lines builds no actor

Found probing `erlang-and-rust-a-file-actor-s-init-read-of-another-of-its-app-s-actors-fails`. On
`main`.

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
