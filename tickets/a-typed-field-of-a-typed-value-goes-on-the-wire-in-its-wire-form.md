---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/a0dfae8c3cf7cdda305f224406add9841e47edc3
---
# Fix: a typed field of a typed value goes on the wire in its wire form

Found fixing `js-sends-a-list-field-of-a-typed-value-as-its-cons-cells`. A typed value held in a
field of another (alone, or in a List) is sent as it is held, `__type` and all, on erlang; rust
doesn't build the script below (`use of moved value: c__1`: a typed local given to two fields).
js sends each in its wire form (`_bv_to_wire`'s `field`, `src/codegen/javascript/runtime/wire.js`).

```brevity
type Column(slug: Text, cards: List[Text])
type Board(name: Text, first: Column, columns: List[Column])
@nested = {
  c Column = Column(slug: "s", cards: ["a", "b"])
  b Board = Board(name: "n", first: c, columns: [c])
  return b
}
@last = (b Board) {
  c Column = b.first
  t Text = List.last(c.cards)
  return t
}
```

`@nested` should reply, on every target:
`re: [[{ name: 'n', first: [{ slug: 's', cards: ['a', 'b'] }], columns: [[{ slug: 's', cards: ['a', 'b'] }]] }]]`,
`ty: [':Board']`. `@last`, sent that value, replies `'z'` for cards `['a', 'z']` on all three
already. erlang's and rust's `bv_to_wire` take one type's field names, so a nested value needs
its own type's fields there.

Want: both, on js, erlang and rust, added to `__tests__/types/type_list_fields.test.js`.
