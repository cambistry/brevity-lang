---
created: 2026-12-21
---
# Fix: a subscription to a local closure is not replayed when a cell it reads changes

Found probing `closures-from-one-site-share-their-captures` (2026-12-21). On `main` (af01473c2)
and that branch alike, js, erlang and rust.

Problem:

```brevity
c *Integer = 100
@mk = (n Integer) -> {
  g = () -> n + c
  return &g
}
@bump. = (v Integer) -> { c <- v }
```

`mk(1)` replies the closure; a `$sub` to its address answers `101` (on the branch, at
`:mk:g:1`; on `main`, at `:mk:g`). Then `bump.(200)`: no replay comes. A file lambda that reads a
cell is replayed (`closure_subscribe_interop.test.js`, `:@0`); a local function's isn't.

Expect: a subscription to a local closure's address is replayed when a cell it reads is written, as
a file lambda's is, on every target; a runtime test.
