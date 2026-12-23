---
created: 2026-12-22
depends_on: ty-is-the-one-type-field, the-tree-contract-and-its-check
assigned: Chriss-Mac-mini
---
# The lowered tree carries each slot's wire tag

notes/codegen-decides-nothing-2026-12-22.md decision 1, for tags. Depends on `ty-is-the-one-type-field`.

Which `ty` a value goes out with (tagged or bare, a function's `%f` profile, a List's element,
a union's member) is chosen in each codegen: `ty_tags.js` (`isDynamicTy`, `wireTypes`), and
`genTyBody` and `tyOf` in js, erlang and rust, each with its own fallbacks. Bugs from it:
`a-function-value-in-a-slot-declared-wider-goes-out-untagged`,
`a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed`,
`a-rest-param-s-profile-in-a-function-tag` (Exterminate).

## Work

- The front end writes each wire slot's tag (static, or read from the value at run time) on the
  lowered tree, once, reduced as the wire wants (`[T]` to `T` at every level).
- Each codegen emits that tag; `genTyBody`/`tyOf` keep only their emission.
- The three bugs above checked, fixed by this or named.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.
