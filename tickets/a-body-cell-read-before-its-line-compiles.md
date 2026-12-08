---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-body-cell-read-before-its-line-compiles
---
# A body's cell read before its line compiles

Found on `parallel-assignment-declares-public-cells`. At the actor's level a cell read above
its declaration is refused ("'c' is read before its declaration (by 'k') — declare 'c' above
it", src/init_order.js). In a function's body it compiles:

```brevity
@body = {
  k = c
  c *Integer = 5
  return k: k
}
```

src/names.js binds a block's cells from the block's start, so `c` resolves; nothing then checks
the order in a body. So `c *Integer, k = 5, c` in a body compiles too, though its values are
read before any item is declared.

Want: the same error in a body as at the actor's level.
