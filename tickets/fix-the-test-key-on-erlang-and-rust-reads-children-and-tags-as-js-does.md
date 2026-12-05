---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/e2cc1cdbfd37f0f9e256b6d1763826896611c563
---
# Fix: the `test` key on erlang and rust reads children and tags as js does

Found replacing cell-read hooks with `test.get` (`review-entire-test-suite-for-unneeded-wrapper-functions`).
js passes each of these; erlang and rust answer differently, alike:

- **A child's cell by `target`** (`{ test: { get: '~seen', target: '~o ~i' } }`) reads null for a
  singleton, and for an instance held by a class's cell (two levels down). Erlang routes `target`
  only for the children `buildChildRoutes` finds in the actor's init body.
- **`test.op` with a `target`** (`{ test: { op: 'now', target: '~counter' } }`, a singleton's public
  function) gets no reply: neither target routes an `op`.
- **A null value's tag:** a `Text?` cell holding null is tagged `Text | null`; js tags it `null`,
  as a reply would.
- **An inferred type's tag:** a cell whose type was inferred is tagged `Anything`; js tags its type
  (`Integer`).

The `test.get` forms of `classes/init_order`, `classes/singleton`, `classes/subclasses` and
`types/type_union` (their cell-read hooks) wait on this; the hooks were kept there.
