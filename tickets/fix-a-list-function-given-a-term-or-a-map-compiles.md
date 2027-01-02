---
created: 2027-01-02
after: fix-a-list-function-given-a-value-that-isn-t-a-list-is-typed-anything
---
# Fix: a List function given a term or a Map compiles
Follow-up of `fix-a-list-function-given-a-value-that-isn-t-a-list-is-typed-anything` (review, 2027-01-02).

Problem: an Integer, a Text, a Boolean or a union given to a List function is refused; a term or a Map isn't, because the check skips declared types and Maps (`known()`):
```brevity
term Point(x: Integer, y: Integer)
@go = (p Point) -> {
  r Integer = List.first(p) ?? 0
  return r
}
```
```
→ { id: '1', op: { go: { x: 1, y: 2 } }, ty: 'Point', fr: 'c' }
← js:     { id: '1', re: 0, ty: 'Integer', to: 'c' }
← erlang: { id: '1', ex: { go: 'error' }, to: 'c' }
```
`List.size(m)` with `m Map[Text, Integer]` compiles too. The same `known()` lets `p < n` of a term and a number through (`fix-a-comparison-of-an-integer-and-a-text-compiles`).

Expect: both refused as a non-List arg, as an Integer is. Front tests.

## Waits on

`fix-a-list-function-given-a-value-that-isn-t-a-list-is-typed-anything` (Accepted, not landed, 2027-01-02): this is its follow-up, and its fix builds on that branch's. Started once it lands.
