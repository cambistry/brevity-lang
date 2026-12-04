---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/eaf00cafd3385f1b8c5027bc1cba45970d514462
---
# Fix: a cell read or written through a class layer goes without `ty`

From `find-op-and-re-that-travel-without-ty`; rule in notes/untyped-messages-are-suspect-2026-11-27.md.

- A `$get` answered through a layer or a `~protected` name replies untagged (10 outputs):
  `classes/layers_remote.test.js:352,354` (`:T:1:~count`, `count *Integer`),
  `classes/extend_remote.test.js:85,94` (`:V:~timeout`), `classes/extend.test.js:96`,
  `cam/members_table.test.js:119` (a public param `@n`).
- A `$set` a class instance forwards to its base in another file goes out `Anything`, though the
  cell's type is at hand (`bv_forward_ty` / `bv_forward_ty_`, used for `$get` beside it):
  rust `src/codegen/rust/handlers.js` (the `$set ` forward calls `bv_base_set(t, v)`, no tag),
  erlang `src/codegen/erlang/preambles.js` `bv_block_wire_` (`bv_base_set_(T_, Payload)`). No test
  covers this relay; the fix needs one. `classes/extend_remote.test.js:181` expects a layer's
  `[[6], '$set']` with no `ty`; `layers_remote.test.js:158` does carry it.
- js `#_ctxSet` (`src/codegen/javascript/classes.js`) sends `$set` to an extender with no `ty`,
  even when a tag is passed, and the `outerSelf` write (`src/codegen/javascript/expressions.js`)
  passes none.

Want: each carries the cell's type on js, erlang and rust, with tests.
