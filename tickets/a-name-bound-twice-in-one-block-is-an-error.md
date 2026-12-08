---
created: 2026-12-08
---
# A name bound twice in one block is an error

From review of `a-name-bound-again-as-a-cell-is-read-as-the-later-cell` (accepted 2026-12-08). The
user: binding a name again in one block "should be illegal soon".

That ticket made a body that binds a name as a local and further down as a cell compile, each
read taking the binding above it (src/init_order.js, `checkBodyOrder`, `bound`):

```brevity
i = List.index_of(claimSlugs, slug)
claimed List[Text] = if (i < 0) [] else [...]
i *Integer = 0          \ the same name, bound again
```

Want: a second binding of a name in one block, as anything (a local, a cell, a destructure's
item), is a compile error naming both lines. A write to a cell (`i <- …`) is no binding. The
board's `splitPane` was renamed (`claimAt`) ahead of it. Then `bound` in `checkBodyOrder` has
nothing left to tell apart: remove it.

Open: whether an inner block (an `if`'s, a lambda's) binding a name its enclosing block binds is
the same error, or shadowing.

Tests: the error, at an actor's level and in a body; a cell written after its declaration still
compiles; the case in `__tests__/classes/init_order.test.js` ("a name bound above, read before a
cell of that name below") becomes this error.
