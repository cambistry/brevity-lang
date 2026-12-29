---
created: 2026-12-23
---
# A capture-free lambda value should be an `FnAddress` node

Follow-up of `the-lowered-tree-names-each-function-value-s-arm`, its decision 1
(notes/function-value-arms-2026-12-23.md, Open).

That ticket gave each function value its address (`at`) and type on its `Function` node, and its row
in `ast.arms`.

Today: decision 1's node is not built. Each target still meets the `Function` node where the value
is written and registers its arm there.

Expect (decision 1): a function value that captures nothing (a named function, a lambda with no
captures) is `FnAddress { at, ty }`, its body only in its row's `fn`.

## Work

- Lower each capture-free `Function` value to `FnAddress { at, ty }` after `nameFnArms`; each target
  emits its arm from the table's row, not from where the value is written.
- One that captures is `Closure` (`a-closure-construction-is-one-node`): settle the order with it.
