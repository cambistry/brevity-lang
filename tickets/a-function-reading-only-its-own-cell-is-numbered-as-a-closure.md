---
title: A function reading only its own cell is numbered as a closure, and takes a lambda's arm
created: 2026-12-27
---
# Fix: A function reading only its own cell is numbered as a closure, and takes a lambda's arm

Problem: `assignClosureAddresses` (src/extract_passes.js) names a function `@0`, `@1`, … when it has
no params and reads a `*` cell (`hasRefRead`), taking it for a reactive closure. A cell the function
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

`@ns` replies `[{ name: "N", slug: "ax" }]`, typed `List[Text]` (expect `["N"]`): the lambda's call
reached `placed`'s arm. The same on `main` and on js (other targets not probed). Found writing the
Brevity board (`kanban/bv/model/board.bv`'s `arrangement!`, ported).

Two defects:
1. Problem: a function reading only its own cells is taken for a reactive closure.
   Expect: it isn't one: a function's own cells are not captured state.
2. Problem: a closure's number and a lambda's share one space without one count. `'@0' names both a
   hole and a function` guards holes only.
   Expect: whatever is numbered, two arms never share a name.

## Closed (2026-12-29)

Merged into `two-function-values-share-an-address-or-have-none`.
