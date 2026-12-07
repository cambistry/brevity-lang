---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-an-instance-s-cell-read-through-a-reference-gives-null
---
# Fix: an instance's public cell read through a lambda param or a constructor param gives null

Found modelling peer sync (`notes/peers-and-types-2026-12-07.md`), js under opre.

Problem: reading another instance's public cell or published constructor param through a
lambda param or a constructor param yields `null`. Reading the same instance by name, through
`List.at(…) as Box`, or through a getter works:

```brevity
Box = *(start Integer) -> {
  @n *Integer = start
  @get = { @n }
}
boxes List[Box] = [Box(1), Box(2)]
a = Box(5)
@viaCell = { List.map(boxes) (b Box) -> { b.n } }      \ [null, null]
@viaGet = { List.map(boxes) (b Box) -> { b.get() } }   \ [1, 2]
@direct = { a.n }                                      \ 5
@atCell = {
  b = List.at(boxes, 0) as Box
  return b.n                                           \ 1
}
```

The same with a published constructor param read through a constructor param
(`Link = *(peer Peer) -> { @name = { peer.name } }`, with `Peer = *(@name: Text) -> …`): `""`
when interpolated, `null` read.

Expected: `b.n` is the cell's value however `b` was bound, on every target.
