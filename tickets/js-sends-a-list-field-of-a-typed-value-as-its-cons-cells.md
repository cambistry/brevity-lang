---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/d8284ef01122f20101cc7206382bf4cd73079e35
---
# Fix: js sends a List field of a typed value as its cons cells

Found building `the-board-model-places-cards-in-columns`, which it blocks: the board's
`Column(slug: Text, name: Text, cards: List[Text])` can't be replied on js. erlang and rust reply
it right.

```brevity
type Column(slug: Text, cards: List[Text])
@one = {
  c Column = Column(slug: "s", cards: ["a", "b"])
  return c
}
```

js replies `re: [[{ slug: 's', cards: { head: 'a', tail: { head: 'b', tail: [] } } }]]`; it
should be `re: [[{ slug: 's', cards: ['a', 'b'] }]]`, `ty: [':Column']`. The same inside a
`List[Column]` reply. `_bv_to_wire` (`src/codegen/javascript/runtime/wire.js`) copies each field
as held: a List field (and likely a field of a type, or a List of them) isn't put in its wire
form. Check the way in too: a typed arg whose field is a List, read with `List.` functions.

Want: a typed value's fields in their wire form out, and their held form in, at any depth, on
js, with a test that runs on all three targets.
