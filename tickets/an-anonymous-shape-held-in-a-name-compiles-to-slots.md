---
created: 2026-12-03
---
# A value of an anonymous shape held in a name should compile to slots

Split from `known-object-shapes-compile-to-slots` (the user, 2026-12-03).

Today: that ticket reads an own call's reply of known shape as its values, with no Object built. A
value of an anonymous shape held in a name is still an Object (a container) on every target:

```brevity
p = (1, n: 2)
a, :n = p
return :a, :n
```

`p` is built as a `BvObject` (js), `{Pos, Map}` (erlang) or `BvObject` (rust), then taken apart.

Expect: its shape is known at compile time, so it can be held as its values (`p_0`, `p_n`) wherever it
is used. It becomes an Object only where its type widens: passed or stored as `Object`, sent,
replied whole.

So a name holding a value of a known anonymous shape is held as its slots on js, erlang and
rust; where it widens, it becomes an Object there. The benchmark in
`known-object-shapes-compile-to-slots` is the baseline.

Not here: a function's own entry (plain args in, plain values out), which is
`own-function-calls-are-direct`.
