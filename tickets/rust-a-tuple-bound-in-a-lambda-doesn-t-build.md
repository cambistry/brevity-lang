---
created: 2026-12-13
---
# Rust: a Tuple bound in a lambda doesn't build

A Tuple written out and bound in a lambda's body fails to build on rust:
`expected Value, found BvObject` at the bind (`let t: Value = BvObject { … }`). js, browser and
erlang reply as expected. Found while working `the-bv-board-builds-and-runs-on-rust`.

```brevity
term Meta(created: Text | null)
@tuple = (cs List[Text]) -> {
  List.map(cs) (c Text) -> {
    m Meta = Meta(created: c)
    t = (created: m.created ?? "")
    t.created
  }
}
```

`{ op: [['2026-12-06'], 'tuple'], ty: [['%t', 'List', ['Text']]] }` replies `['2026-12-06']`.

## Want

It builds and replies so on rust, with a test on every target.
