---
created: 2026-12-07
---
# A read of an instance's public cell, replied, has no `ty`

Found on `fix-a-call-s-list-of-records-in-a-tuple-field-replies-null`.

```brevity
type Entry(key: Text, time: Integer)
Box = *(start Integer) -> {
  @es *List[Entry] = [Entry(key: "a", time: start)]
}
b = Box(1)
@viaCell = { return (x: b.es) }
```

On every target `@viaCell` replies with no `ty` (`re: [{ x: … }]` alone), and on js its
entries aren't wired: `{ __type: ':Entry', key: 'a', time: 1 }` where the wire form is
`[{ key: 'a', time: 1 }]`. The cell's type is declared, so the read's is known: the reply should
be `re: [{ x: [[{ key: 'a', time: 1 }]] }], ty: [{ x: ['%t', 'List', [':Entry']] }]`, as a cell of
our own replies (`return (x: mine)`).

The same read as a function's whole value, `@direct = { a.n }` with `a = Box(5)` at file level,
replies `re: [5]` with no `ty` on js.

Tests: the cases above on js, erlang and rust, beside `__tests__/classes/instance_replies.test.js`.
