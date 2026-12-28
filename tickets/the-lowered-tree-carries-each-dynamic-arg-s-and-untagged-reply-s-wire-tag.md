---
created: 2026-12-28
assigned: Chriss-Mac-mini
after: the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag
---
# The lowered tree carries each dynamic arg's and untagged reply's wire tag

Split from `the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag` (2026-12-28), which lowered
cells', params', tails', args', sets' and `$as` replies' tags (src/slot_tags.js). These are the
rows of its table, and the copies it found, that are still decided in each codegen
(notes/codegen-decides-nothing-2026-12-22.md decision 1, table "4. A slot's wire tag"):

| Rule | js | erl | rs |
|---|---|---|---|
| An untagged reply tagged from its value | `genClass` (`_bvTyOf`), `delegatedTyLine` | `makeErlDispatchRet`, `lambdaValueReply`, `genLambdaHandlerInner` | none (`ty_re` left out) |
| An arg to an `Anything` or union param: a function reference by its signature, a Blob as `Blob`, an actor as `*` | none | `erlDynArgOf` | `rustDynArgOf`, `rustInstanceDynArg` |
| A Tuple in a dynamic slot keeps its layout | | | `handleTypedBind_Generic`, `genRustTypedBindBody` |
| A List function's call of a function value: its args' tags by `{ty}` | | `erlEachCall`, `erlCallArgTyped`'s fallback (`erlSlotTag`) | |
| A Tuple literal's entry types (`positional_types`, `named_types`) | `ObjectConstructor` (`slotText`) | | |
| An own call's lambda and tuple args, read off the value | | | `genRustFnCallExprBody` |
| A literal's type | `inferLiteralType` | its copy | its copy |

Which statement is a body's tail value, found in each codegen, is `a-body-s-trailing-statement-as-its-value-is-decided-once`'s.

## Work

- Each carries its tag (or type) on the tree, as the split's fields do (src/tree_contract.js, a
  `front` test each); each codegen emits it by its one emitter (`jsTag`, `erlTag`, `rustTag`).
  `erlSlotTag` and js's `slotText` go.
- Where the targets differ (rust tags no untagged reply; only erlang and rust tag a dynamic arg),
  one answer, tested on every target.

## Tests

As the split's (notes/front-end-tests-2026-12-22.md): the rule in `front`, against the contract;
end-to-end tests narrowed to one rendering case per node kind and field value, per target.
