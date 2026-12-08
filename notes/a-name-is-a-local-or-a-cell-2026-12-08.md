# A name in one block is a local or a cell (2026-12-08)

## Decision

In one block (a body, an actor's own block), a name is bound as a local or declared a cell, never
both, and a cell is declared once. Each is a compile error naming both lines:

```brevity
i = List.index_of(claimSlugs, slug)
claimed List[Text] = if (i < 0) [] else [...]
i *Integer = 0          \ 'i' is bound as a local on line 1 and declared a cell on line 3
```

A destructure's names are locals, or cells where an item declares one (`a *Integer, b = …`).

## What stays

- A local bound again is a rebinding (`a = 1`, then `a = a + 1`;
  `ssa-immutability-2026-04-09.md`); a rebind keeps the type the name has
  (`untyped-binds-take-their-value-s-type-2026-12-02.md`).
- A cell's write, `i <- …`, binds nothing.
- An inner block's bindings are its own, as before: a nested scope that rebinds a name keeps its
  own (`use-as-binding-2026-11-18.md`), and an `if` block's rebinding of an enclosing name is the
  error it already is.

## Reasons

The user (2026-12-08): the board's `splitPane` shape "should be illegal". A name that is a local
above a line and a cell below it reads as one name and is two; which one a read takes depends on
where it stands, which the body-order check had to work out.
