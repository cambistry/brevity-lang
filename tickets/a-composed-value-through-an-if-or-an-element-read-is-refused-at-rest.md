---
created: 2026-12-26
---
# Fix: a composed value through an `if` or an element read should be refused at rest

Follow-up of `a-collection-literal-of-mixed-elements-at-rest-needs-a-declared-type` (its review,
2026-12-26). notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is typed".

Problem: `src/composed_types.js` checks only a List literal or a List function at the top of a value
at rest. On the branch, these compile, alike on js, erlang and rust:

```brevity
ints List[Integer] = [1]
ys = if (c) List.append(ints, "a") else ints   \ compiles: ys a composed List[Integer | Text], unwritten
x = List.first([1, "a"])                       \ compiles: x a composed Integer | Text | null, unwritten
```

Expect:
- A value at rest whose type the compiler composed is refused wherever the composition sits in
  it: an `if`'s branch, a `??`, an element read (`first`, `last`, `[i]`), a parenthesized value.
  Ask what else reaches a bind or a reply and carries a composed type, not just these two.
- The refusal names the bind: a lambda bound to a name (`f = () -> [1, "a"]`, `o = { xs: [1, "a"] }`)
  is named (`'f' replies…`), not "A function".
- The type it says to write spells a nullable member `?`: `[1, null, "a"]` should suggest
  `List[(Integer | Text)?]` or the shape the note settles, not `List[Integer | null | Text]`.
- `front` tests of each.

Right today, settled by the user in that review (2026-12-26), kept as they are:
- `xs = [1, 2.5]` is refused unwritten: an Integer and a Decimal are mixed elements.
- A lambda given as an arg is at rest: `List.map(xs, (x) -> [x, "a"])` needs
  `(x) : List[Integer | Text] -> …`.

Not part of this: the `if` of differing values (`x = if (c) 1 else "a"`), which is
`which-values-besides-a-list-compose-a-type`.

## Closed (2026-12-29)

Merged into `a-value-that-doesn-t-fit-its-written-type-compiles`.
