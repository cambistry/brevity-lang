---
created: 2026-12-20
---
# Fix: a term field typed a List of a shape compiles

Problem:

```brevity
term Q(xs: List[(Integer, Integer)])
```

compiles on js, erlang and rust: `checkListElements` walks only `ast.actors`, so a term's field is
never checked. A List's element is one value; `List[(…)]` on a param, a cell or a return type is
already refused, "takes elements of 2 values".

Expect: the same refusal for a term's field.
