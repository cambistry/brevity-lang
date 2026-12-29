---
created: 2026-12-28
---
# Fix: A class holding an overload fails every call on js

Found probing `the-lowered-tree-carries-each-slot-s-wire-tag`; on `main` (80fa1f1cc) too.

Problem: a class whose body holds an overload of file-level functions answers every op with `ex:
error` on js, even one that doesn't touch it; erlang answers.

```brevity
g = (x Integer) -> x
p = (x Text) -> x
C = () -> *{
  h = (&g, &p)
  @one = { return 1 }
}
@withOverload = {
  c = C()
  return c.one()
}
```

| | js | erlang |
|---|---|---|
| `withOverload` | `ex: {withOverload: 'error'}` | `re: 1, ty: 'Integer'` |

Expect: `withOverload` replies `1` on js, as on erlang.

Not probed: rust; an overload of the class's own functions; one in a handler's body.

## Work

- Find the fault (the host's `fault` hook holds it, classes.js `catch (err)`), fix it on js.
- A runtime test on every target: the class's own op, and one that calls through `h`.

## Closed (2026-12-29)

Merged into `a-class-can-t-use-the-file-s-function-as-a-value`.
