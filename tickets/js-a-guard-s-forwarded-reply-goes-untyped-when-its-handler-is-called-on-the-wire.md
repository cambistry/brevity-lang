---
created: 2026-12-12
---
# js: a guard's forwarded reply goes untyped when its handler is called on the wire

Found by the reply-shape report's wire sends (`the-reply-shape-matrix-builds-through-each-target-s-compiler`).
On js and browser, a handler whose guard and tail both forward a reply of several values or of a
union replies with no `ty` when it's called on the wire; called from another handler in the same
actor, it replies typed. Erlang and rust reply typed both ways (where they build).

```
Cu = *{
  @m = (b Boolean) -> {
    if b { return "x" }
    return 9
  }
}
@f = (b Boolean) -> {
  c = Cu()
  if (1 < 2) {
    return c.m(b)
  }
  return c.m(b)
}
@r = { return @f(true) }
```

| Message | Reply on js | Wanted |
|---|---|---|
| `op: "r"` | `re: "x", ty: "Text"` | the same |
| `op: [[true], "f"], ty: "Boolean"` | `re: "x"` (no `ty`) | `re: "x", ty: "Text"` |

The same with `span` (a recursive local function replying `(lo, hi + k)`) bound and replied in
a guard: on the wire `re: [1, 10]` with no `ty`; wanted `ty: ["Integer", "Integer"]`.

Every value is typed (notes/every-name-is-typed-2026-12-08.md): a reply without its `ty` is the bug.

## Reply-shape rows

- `a forwarded reply of a union, its Text | bare | guard | on the wire`
- `a forwarded reply of a union, its Integer | bare | guard | on the wire`
- `a recursive local function replying several values | bound | guard | on the wire`
