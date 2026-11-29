---
created: 2026-11-28
---
# A named field of a type should have an automatic `!` on a cell

From the discussion of `a-set-clause-gives-a-type-s-view-a-put`.

```brevity
type Item(count: Integer, label: Text)
i *Item = Item(count: 0, label: "x")
i.count!(3)        // i <- Item(count: 3, label: i.label)
```

Want: on a cell of a type, each named field `f` gives `x.f!(v)`, a write of the whole value
with `f` replaced. A declared `set f` (from that ticket) is used in its place.

Open: whether `x.f <- v` follows from it without a `set`, and how a positional field is named.
