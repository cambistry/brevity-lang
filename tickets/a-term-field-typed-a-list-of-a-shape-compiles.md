---
created: 2026-12-20
---
# A term field typed a List of a shape compiles

```brevity
term Q(xs: List[(Integer, Integer)])
```

compiles on js, erlang and rust: `checkListElements` walks only `ast.actors`, so a term's field is
never checked. A List's element is one value; `List[(…)]` on a param, a cell or a return type is
refused "takes elements of 2 values". Want the same refusal for a term's field.
