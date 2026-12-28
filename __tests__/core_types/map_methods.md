# Map Functions

LLM orientation: this document summarizes the Map functions tested in [`map_methods.test.js`](map_methods.test.js), with their compile errors in [`map.front.test.js`](../front/core_types/map.front.test.js). The design is notes/map-and-collection-literals-2026-12-26.md.

## Forms

```brevity
c *Map[Text, Integer] = { "b" => 2, "a" => 1 }
none Map[Text, Integer] = {}
made Map[Text, Integer] = Map()
any *Map = {}

@size = () -> c.size
@keys = () -> Map.keys(c)
@get = (k Text) -> c[k]
@with = (k Text, v Integer) -> Map.put(c, k, v)
@put! = (k Text, v Integer) -> { c.put!(k, v) }
```

`Map[K, V]` always takes two types, and its key is `Text` or `Integer`. A bare `*Map` is `Map[Anything, Anything?]`. A literal is typed as a List literal is: its keys' types joined, and its values'. `{}` and `Map()` are the empty Map, typed by a slot, a param, a declared reply or `as`, and refused anywhere else. A constant key written twice is a compile error.

## Functions

- `Map.size(m)` -> `Integer`
- `Map.empty?(m)` -> `Boolean`
- `Map.has?(m, k)` -> `Boolean`
- `Map.keys(m)` -> `List[K]`, sorted
- `Map.values(m)` -> `List[V]`, in their keys' order
- `m[k]` -> `V | null`, `null` for a key it doesn't hold
- `Map.put(m, k, v)` -> a new Map; `m` is as it was
- `Map.remove(m, k)` -> a new Map
- `c.put!(k, v)`, `c.remove!(k)` write a cell's Map

A dot form reads a cell (`c.size`), and a writing form (`put!`, `remove!`) writes it. A value takes `Map.f(m, …)`, as a List does. A key of a type the Map's key isn't is a compile error.

## Order and equality

A Map is iterated, and sent, sorted by key: Integers before Texts, Integers by value, Texts by their code points. `==` compares content: the same keys, each with an equal value.

## On the wire

Its entries sorted by key, as `[k, v]` pairs, its `ty` each entry's tags. One entry is its pair alone, as a List of one is its element. An empty Map is `[]`, its `ty` `["%t", "Map"]`.

```
re: [["a", 1], ["b", 2]], ty: ["%t", "Map", [["Text", "Integer"], ["Text", "Integer"]]]
re: ["a", 1], ty: ["%t", "Map", ["Text", "Integer"]]
re: [], ty: ["%t", "Map"]
```

A Map read off the wire takes its type's form too, `["%t", "Map", [K, V]]`, each entry a `(K, V)`. The HTML document's `data:` takes a `Map[Text, Text]`: `div(data: { "role" => "main" })` sets `data-role="main"`.
