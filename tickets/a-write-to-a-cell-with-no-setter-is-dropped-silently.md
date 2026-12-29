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

Expect: whatever isn't settable, a write to it is a compile error where it's written
(memory/compiler.md, no silent acceptance), never a message no arm answers. A settable cell takes
the write.

Decide: which cells are settable, the user's: a union of value types is a value, as the setter's
comment reasons for the base types.

Its test, with such a union settable: `__tests__/classes/outer_writes.test.js`, a step writing
`either` from `W` and reading it back (`re: 'a', ty: 'Text'`), on every target.
