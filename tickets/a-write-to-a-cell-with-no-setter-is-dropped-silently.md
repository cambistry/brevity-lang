---
created: 2026-12-28
---
# Fix: a write to a cell with no setter is dropped silently

Found working `the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag`; on `main` (d7a46365f) too,
on js and erlang (rust not run).

Problem: a class writes its enclosing actor's union cell: it compiles, the write goes out as a
one-way `$set.`, and no arm takes it. The cell keeps its value, and nothing says why.

```brevity
either *Integer | Text = 0
@W = () -> *{
  @lit! = { either <- "a" }
}
```

`$new` to `:W`, `lit!` to `:W:1`, then `test: { get: '~either' }` replies `re: 0, ty: 'Integer'`.

Why: a cell gets a setter (`set.c`, `set@c`) only when its type is one of `Integer`, `Text`,
`Boolean`, `List`, `Decimal`, or a union naming `class` (`src/parser.js` PROTECTED_SETTER_TYPES
and the `set@` synthesis beside `cellGetter`). A union of those, `Anything`, a term, a nullable
get none, yet an OuterSet to one compiles.

## Decision

2026-12-29, the user: normal scope visibility. Code inside an actor, a class declared in it
included, writes any of the actor's `*` cells, public or private, whatever the cell's type. Code
outside it writes only its public (`@`) cells.

Expect: a write from inside scope reaches the cell, for a cell of every type (a union, `Anything`, a
term, a nullable). A write the rule doesn't allow is a compile error where it's written
(memory/compiler.md, no silent acceptance), never a message no arm answers.

Its test: `__tests__/classes/outer_writes.test.js`, a step writing
`either` from `W` and reading it back (`re: 'a', ty: 'Text'`), on every target.

## Closed (2026-12-29)

Merged into `a-set-on-a-held-actor-or-an-outer-cell-is-lost`.
