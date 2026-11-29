# Chains through a type's views — 2026-11-29

Decided in review. Builds on `type-views-get-and-put-2026-11-28.md` ("On a cell"), which it
settles for chains; where they differ, this wins. Takes in the open question of
`a-named-field-has-an-automatic-bang-on-a-cell`.

## A view's part is a value of its own type

A view gives a value of a declared type, with its own views and fields. On a cell a chain of
names reads through each part (`d.meta.status` is the `status` field of `Doc.meta(d)`) and
writes back through each.

## `<-` needs a `set`; `!` comes free

The automatic `!` is a property of using a type as a view: every part of a cell's value has it.

| Last part | `<-` | `!` |
|---|---|---|
| a view with `set` | the put | the put |
| a view without `set` | error | a function of the type that takes and gives it |
| a named field with `set` | the put | the put |
| a named field without `set` | error | the field replaced in a new value of its type |

So `d.meta.status <- v` needs `set status`, and `d.meta.status!(v)` means the same thing with
or without one. One name is the same rule: `i.count!(3)` on a cell replaces `count`;
`i.count <- 3` needs `set count`.

## The parts in the middle are put back

From the last part up, each new part goes into the one above it, and the cell is written once.
A view in the middle needs its `set`; a named field in the middle uses its `set`, else is
replaced. A `set` in the middle takes the part alone. A put that fails fails the whole write,
and the cell keeps its value.

## Values have no `!`

A value (not a cell) has no `!`, through a chain or not. A field that holds a function's address
is invoked by `!` (`reference-fields-in-types-2026-10-26.md`), not written.

## `<|` updates (2026-11-29, `a-type-s-update-entry-gives-its-cells-the-update-operator`)

The update operator, `<|`, on a cell of a type is `t <- T.update(t, args)`: the type's
`update` entry, its args after the value written as a call's (`c <| by: 2`). A type of named
fields without one has a free `update`: the fields given replaced, the rest kept
(`tk <| status: "done"`). Any other type has none, and `<|` on its cell is an error. Through a
chain the last part is updated, then put back as `<-` puts it; on a `File[C]` it is a versioned
write. `t <| args` and `t.update!(args)` write the same.

## A File of a type is written as a cell of it

`columns = File[Lines]("./columns")` binds the File's address (one `$new`), typed with `Lines`.
Each use is lowered on the program's side through a cell of `Lines` made from the File's text,
so every rule above applies to it: a read reads the File, then the cell; a write of a part
reads, puts through each part, and writes the text back on condition the version read hasn't
moved, failing with `conflict` when it has (the host's version check, so it catches a writer
outside the program too); a whole write (`columns <- Lines.from(xs)`) is one unconditional write
of the value's text. A destructure takes the content positionally and the File's metadata by
name. A File holds Text, so its type is one of one Text field.

## Open

- Replacing a field of a type with positional fields needs a way to name them; for now such a
  type's field is written through a `set`.
- A chain isn't subscribable (`sub d.meta.status`), as one view isn't:
  `investigate-dot-chains-on-a-cell-derive-a-live-cell`.
