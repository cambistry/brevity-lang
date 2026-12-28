# The reply-shape matrix, in two stages (2026-12-28)

Refines notes/front-end-tests-2026-12-22.md for the reply-shape matrix (`__tests__/types/reply_shapes.js`),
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

## Open

- **A shape whose rule is still decided in codegen** has no contract field for `front` to check
  (the `decides_nothing` allowlist). Until its rule is lowered, it needs a stand-in: kept as a
  runtime case, or its stage-1 test waits on the lowering.
- **Composition:** a combination of nodes rendered wrongly together, where each renders right
  alone. Most `HARVESTED` reads are such cases. Whether they are rendering cases of their own, or
  their `front` shape plus their parts' rendering cases.
