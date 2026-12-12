---
created: 2026-12-12
---
# The reader takes an unreduced `[T]` inside a `ty`

`notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md`: "`ty` collapses everywhere, `op`
included: … `[T]` reduces to `T` at every level." The reader refuses an outer `[T]` but not an
inner one. On `main` (c8dc1d7a), `_bv_malformed` (src/codegen/javascript/runtime/wire.js:411):

| Message | Reader | Wanted |
|---|---|---|
| `op: [[7], "f"], ty: ["%t", "List", "Integer"]` | ok | ok |
| `op: [[7], "f"], ty: ["%t", "List", ["Integer"]]` | ok | malformed |
| `op: [[5], "f"], ty: ["Integer"]` | malformed | malformed |

Found reviewing `the-reply-shape-matrix-builds-through-each-target-s-compiler`, whose load check
leans on this reader (its step 6).

Want: an unreduced `[T]` anywhere in a `ty` (a List tag's element, a named slot's, a nested
tuple's), in `op` and in `re`, refused as malformed on every target's reader (js and browser,
erlang, rust, the opre host); a test on each. Not checked yet: the `re` side, and the other
targets' readers.
