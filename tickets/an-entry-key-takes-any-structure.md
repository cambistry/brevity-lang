---
created: 2026-12-07
---
# An entry's key should take any structure

`bracket-access-2026-11-30.md`: one key per subscript "for now", `m[r, c]` later.

Expect: (the user, 2026-12-07) square brackets take whatever Object/tuple structure they want, so a
type's entry's key is a pattern, as a param list is:

```brevity
type Grid(List[Text]) {
  @[r Integer, c Integer] = (g self) -> …
}
g[1, 2]
```

Today: refused, "'[…]' in a type's block takes one key" (`src/parser.js`).

Needs: the key's shape in the declaration (several keys, named keys, nested), the subscript's
(`g[1, 2]`, `g[r: 1, c: 2]`), how a set entry (`set @[r Integer, c Integer]`) takes its value beside
them, and an actor's entries, whose key is Text since it names the entry on the wire
(`Dir:1:[a.md]`): say whether they stay one Text key. A design pass with the user first; then js,
erlang and rust.
