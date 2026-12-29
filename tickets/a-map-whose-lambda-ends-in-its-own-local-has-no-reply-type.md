---
title: A map whose lambda ends in its own local has no reply type
created: 2026-12-14
---
# Fix: a map whose lambda ends in its own local has no reply type

## Problem

A handler replying a `List.map` whose lambda's block ends in a local it bound is refused, on
every target, `main` included (3063d3a5):

```brevity
@f = (hs List[Integer]) -> List.map(hs) (h Integer) -> {
  y Integer = List.sum(List.take(hs, h))
  y
}
```

"A reply's value has no type: nothing gives one. Write it: 'v T = …', then reply v". The same with
`n Text = …; n`. A lambda of one expression (`(w Integer) -> { Math.min(h, w) }`) types today, and
so does the map bound typed first (`ys List[Integer] = List.map(…)`, then `ys`). `y` is typed, so
the lambda's reply should be `Integer` and the map's `List[Integer]`.

Found probing `the-bv-board-builds-and-runs-on-rust`.

## Expect

The map's type taken from its lambda's last value, a local's declared or inferred type included;
a runtime test on every target.
