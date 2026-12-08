---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-name-bound-twice-in-one-block-is-an-error
---
# A name bound as a local and as a cell in one block is an error

From review of `a-name-bound-again-as-a-cell-is-read-as-the-later-cell` (accepted 2026-12-08). The
user: binding a name again in one block "should be illegal soon".

That ticket made a body that binds a name as a local and further down as a cell compile, each
read taking the binding above it (src/init_order.js, `checkBodyOrder`, `bound`):

```brevity
i = List.index_of(claimSlugs, slug)
claimed List[Text] = if (i < 0) [] else [...]
i *Integer = 0          \ the same name, bound again
```

Want: a name bound in one block both as a local (`i = …`, a destructure's item) and as a cell
(`i *Integer = …`), in either order, is a compile error naming both lines; so is a cell declared
twice. A write to a cell (`i <- …`) is no binding. A plain local bound again (`a = 1`, then
`a = 2`) stays legal: SSA rebinding (notes/ssa-immutability-2026-04-09.md,
notes/untyped-binds-take-their-value-s-type-2026-12-02.md: "a rebind keeps the type the name
has"); its type check is `a-rebind-of-another-type-compiles`. The board's `splitPane` is renamed
(`claimAt`). Then `bound` in `checkBodyOrder` has nothing left to tell apart: remove it.

## Decision (2026-12-08)

Scope as above: a local and a cell of one name, or a cell twice, in one block. The user named the
`splitPane` shape illegal; a plain local rebind is the language's SSA rebinding and stays. An inner
block (an `if`'s, a lambda's) binding a name its enclosing block binds is out of scope: shadowing
as today (`use-as-binding-2026-11-18.md`, a nested scope that rebinds the name keeps its own).

Tests: the error, at an actor's level and in a body; a cell written after its declaration still
compiles; the case in `__tests__/classes/init_order.test.js` ("a name bound above, read before a
cell of that name below") becomes this error.
