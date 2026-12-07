---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-a-call-s-list-of-records-in-a-tuple-field-replies-null
---
# Fix: a call's List of records, put in a field of a returned tuple, replies [null]

Found modelling peer sync (`notes/peers-and-types-2026-12-07.md`), js under opre.

Problem: a getter's `List[Entry]` reply, returned in a named field of a tuple, replies its
elements as `null`, though `ty` says `List[:Entry]`. The cell read directly, or the getter's
reply returned bare, is right:

```brevity
type Entry(key: Text, time: Integer)
Box = *(start Integer) -> {
  @es *List[Entry] = [Entry(key: "a", time: start)]
  @get = { @es }
}
b = Box(1)
@viaCell = { return (x: b.es) }     \ re: [{ x: [Entry] }]
@viaGet = { return (x: b.get()) }   \ re: [{ x: [null] }], ty: [{ x: ['%t', 'List', [':Entry']] }]
@bareGet = { b.get() }              \ re: [[Entry]]
```

Expected: `@viaGet` replies as `@viaCell` does, on every target.
