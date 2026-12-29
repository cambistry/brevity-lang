# The reply-shape matrix, in two stages (2026-12-28)

Refines notes/front-end-tests-2026-12-22.md for the reply-shape matrix (its rows `__tests__/front/types/reply_shapes.js`),
which notes/typed-tree-2026-12-09.md decision 9 made the specification and the regression net. The
user, deciding `retire-the-reply-shape-matrix-for-targeted-tests`.

## Decision

1. **The replacement keeps the matrix's coverage, not just its bugs.** Every shape the matrix
   builds is covered: each read (`READS`, `HARVESTED`) in each reply form in each place, its
   refusals, and its programs (`PROGRAMS`).
2. **Two stages, not one multiplexed run.** The matrix runs each shape from source to a running
   program, on every target, so a shape crosses the source's axes with the targets'. Its
   replacement tests the two halves apart:
   - **Source to tree:** each shape compiled to the lowered tree and checked against the tree's
     contract (src/tree_contract.js) in `front`. Its refusals are checked there too.
   - **Tree to running code:** each node kind with each value of its contract fields, rendered on
     every target, built from source.
3. **The exhaustive stage is `front`.** The full cross-product of read, form and place lives
   there. It builds and runs nothing, so it is cheap at any size. The rendering stage covers node
   kinds and field values, not shapes.
4. **The matrix's machinery goes** once the two stages hold its coverage: its matrix tests
   (`reply_shape_matrix`, `typing_pass_matrix`, `reply_shape_runs`) and `report:shapes`.

## Reasons

- What the matrix multiplied was builds: about 1,600 shapes, each through a Rust build on every
  target. The cross-product itself is cheap where nothing is built.
- A rule tested where it is decided can't be passed by three codegens agreeing. A rule tested
  through its rendering can (notes/front-end-tests-2026-12-22.md, Reasons).

## Coverage, where it stands

- **Source to tree:** `__tests__/front/types/reply_shapes.front.test.js`, over the rows of
  `__tests__/front/types/reply_shapes.js`: every shape of `READS` and `HARVESTED` in every place,
  each reply's slots checked against the row's `ty` (a static tag as it admits it, a slot of a
  union or `Anything` read off its value), each refusal by its rule, and each program's probe.
- **Tree to running code:** `__tests__/types/reply_rendering.test.js`, each kind of slot tag in
  each place, on every target. Beside it, each row's runtime case: `reply_reads.test.js` (each
  read, on the wire and by a call), `reply_harvested_reads.test.js`, `reply_programs.test.js`.
- The tree carries each reply's `ty` and each slot's tag (src/slot_tags.js, src/tree_contract.js),
  the dynamic arg's and the untagged reply's included
  (`the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`), so every
  shape's rule has a contract field `front` checks.
- A harvested row (a bug the matrix once found, often pieces rendered wrongly together) keeps its
  `front` case and its runtime case, as every row does.
