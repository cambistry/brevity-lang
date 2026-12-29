---
created: 2026-12-23
---
# A private function's row should join the arm table

Follow-up of `the-lowered-tree-names-each-function-value-s-arm` (notes/function-value-arms-2026-12-23.md, Open).

Today: a private function passed by name to another actor (`&helper`, `#<:~helper>`) is answered by
its op `~helper`. Its row is made in codegen by a shared helper (`ownFnArms`,
src/codegen/send_scopes.js), which decides which functions are value-addressable (`/^[a-z_]/i`)
beside the front end's table.

Expect: the front end's table (`ast.arms`) holds every row, and codegen makes none.

## Work

- Each private function that can be a value gets its row in `ast.arms` (src/fn_arms.js), its `ty`
  its value's; `ownFnArms` goes, and every target's table is `ast.arms` alone.
- A `front` test of its row, beside `__tests__/front/addresses/fn_arms.test.js`.
