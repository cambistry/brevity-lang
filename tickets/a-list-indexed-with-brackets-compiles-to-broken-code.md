---
created: 2026-12-16
---
# Fix: a List indexed with brackets compiles to broken code

Found readying `overloads-are-tuples-a-the-paren-syntax`; `main` (24f74135) does the same.

Problem:

```
@listed = (n Integer) -> {
  xs = [5, n]
  return xs[1]
}
```

This compiles, to code that fails. `op: [[3], 'listed']`: js `ex: { listed: 'error' }`; erlang
doesn't compile ("variable 'Xs__1_pos' is unbound"); rust doesn't build ("no field `positional` on
type `Value`"): `xs[1]` is read as a tuple's slot. A List's element is `List.at(xs, 1)`.

Expect: not decided which, by the user's word; the same on every target, with a test either way.

Decide: `[i]` on a List is a compile error naming `List.at(xs, i)`, or it reads the element.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `xs[i]` reads the element (notes/nullable-reads-2026-12-04.md): `listed` replies `3`, and a miss `null`, on js, erlang and rust.
