---
created: 2026-12-31
blocked: design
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

## Blocked

Waits on a design decision, `design-ref-params-in-service-documents` (Inbox, not decided): how a
document writes a composite ref param's type. A scalar one has a default, its ref tag (`"*Text"`);
no composite ref has a tag anywhere on `main`, on the wire or in a document.

Two questions:

1. **Which ref params take a granted address.** Today src/entry_grants.js gives one (`refSlots`,
   `holdsValue`) only to a ref param of a value type; a `*List[Integer]` param isn't one. Leaning:
   every ref param, whatever its type, as a `*Text` one does: a ref is a cell's address whatever it
   holds.
2. **How its type is written.** Options for `x *List[Integer]`:
   - A: the sigil on the tag's head: `["*%t", "List", ["Integer"]]`, as `"*Integer"` is the sigil on
     a scalar's name. Leaning A: one rule for both, read off the head.
   - B: a ref tag wrapping the value's: `["%r", "*", ["%t", "List", ["Integer"]]]`.
   - C: the written type as text: `"*List[Integer]"`.

Done: nothing; not started. Next: on a decision, give every ref param its address
(src/entry_grants.js), write its document tag (src/service_doc.js), and a `front` test of the
document's args for a `*List[Integer]` param.
