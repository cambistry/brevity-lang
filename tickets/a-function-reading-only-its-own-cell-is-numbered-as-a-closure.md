---
title: A function reading only its own cell is numbered as a closure, and takes a lambda's arm
created: 2026-12-27
---

`assignClosureAddresses` (src/extract_passes.js) names a function `@0`, `@1`, … when it has no
params and reads a `*` cell (`hasRefRead`), taking it for a reactive closure. A cell the function
declares itself counts. The number is taken from a count of its own, so it collides with the file's
lambdas, numbered `@0`, `@1`, … by src/fn_arms.js. Two arms then answer `@0`, and the first wins.

```brevity
term Column(slug: Text, name: Text)
known = () -> List.map(["ax"]) (spec Text) -> { Column(slug: spec, name: "N") }
placed = () -> {
  seen *List[Text] = []
  return List.map(known()) (c Column) -> {
    seen <- List.concat(seen, ["y"])
    c
  }
}
ns List[Text] = List.map(known()) (c Column) -> { c.name }
@ns = () -> ns
```

`@ns` replies `[{ name: "N", slug: "ax" }]`, typed `List[Text]`: the lambda's call reached
`placed`'s arm. The same on `main` and on js (other targets not probed). Found writing the
Brevity board (`kanban/bv/model/board.bv`'s `arrangement!`, ported).

Two defects:
1. A function's own cells are not captured state: reading only them is not a reactive closure.
2. A closure's number and a lambda's share one space without one count: whatever is numbered,
   two arms must never share a name. `'@0' names both a hole and a function` guards holes only.
