---
created: 2026-12-16
---
# A List indexed with brackets compiles to broken code

Found readying `overloads-are-tuples-a-the-paren-syntax`; `main` (24f74135) does the same.

```
@listed = (n Integer) -> {
  xs = [5, n]
  return xs[1]
}
```

Compiles. `op: [[3], 'listed']`: js `ex: { listed: 'error' }`; erlang doesn't compile
("variable 'Xs__1_pos' is unbound"); rust doesn't build ("no field `positional` on type `Value`"):
`xs[1]` is read as a tuple's slot. A List's element is `List.at(xs, 1)`.

Done when: `[i]` on a List is a compile error naming `List.at(xs, i)`, or reads the element on
every target, by the user's word; a test either way.
