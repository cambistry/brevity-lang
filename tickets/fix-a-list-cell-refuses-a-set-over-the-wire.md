---
created: 2027-01-01
branch: t/fix-a-list-cell-refuses-a-set-over-the-wire
---
# Fix: a List cell answers a `$set` over the wire `unhandled`

Problem: on js (`main`, 5f9ac1f59), a `$set` of a `List` cell is refused, where an `Integer` cell's is taken:

```brevity
@names *List[Text] = []
@count *Integer = 0
```

| Message | Today |
|---|---|
| `op: { $set: 3 }, to: ':count', ty: 'Integer'` | `re: '#<:count>', ty: '*Integer'` |
| `op: { $set: ['alpha', 'beta'] }, to: ':names', ty: ['%t', 'List', ['Text', 'Text']]` | `ex: { $set: 'unhandled' }` |

The List's tag is a lone tag, so its args are the one value, as the Integer's are (notes/wire-op-call-object-2026-12-15.md). No test sets a List cell over the wire. The other targets are unchecked.

Expect: a List cell takes a `$set` as any cell does, and replays it to its subscribers (a List of one as its element, tagged `['%t', 'List', T]`), on every target, with a test. Found by `the-reader-takes-an-unreduced-inner-ty`, whose subscription test writes its List cell from a function for this reason.
