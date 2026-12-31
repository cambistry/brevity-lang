---
created: 2026-12-31
---
# Fix: a ref param of a List is documented without its ref

Found working `a-grant-reaches-a-callee-known-by-value-or-by-its-document` (2026-12-31), on `main` too.

Problem: a published function's ref param is documented as its ref type (`x *Text` as `"*Text"`), but one of a
List type isn't one src/entry_grants.js gives a granted address (`refSlots`, `holdsValue`), and its document
says only its value type, the ref dropped:

```brevity
@put! = (x *List[Integer]) -> { x <- [1] }    \ documented: args [["%t","List",["Integer"]]]
```

A caller reading the document can't tell it takes a ref.

Expect: a ref param is documented as a ref param, whatever its type; which ref params take a granted
address, and how a composite one's ref type is written in a document (`design-ref-params-in-service-documents`),
settled or asked.

Tests: a `front` test of the document's args for a `*List[Integer]` param.
