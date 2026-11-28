# Type namespaces: open questions settled — 2026-11-27

Decided in discussion. Extends `type-namespaces-2026-11-25.md` and settles its open questions,
except purity checking and generics.

## Explicit params, no `self`

A namespace function takes the value as an ordinary param; the type's fields are not in scope:

```brevity
type Item (count Integer) {
  bump = (i Item) -> Item(count: i.count + 1)
  label = (i Item) -> "#{i.count}"
}
```

## Calls on a cell of the type

- **`i.bump!`** on a cell `i *Item` is `i <- Item.bump(i)`. It's automatic: every entry whose
  first param is the type and which returns the type gets it, with nothing declared. This is the
  sugar a List cell already has (`ns.reverse!` is `ns <- List.reverse(ns)`).
- **`i.label`** on a cell is `Item.label(i)`, a read: it doesn't change the cell.

On a plain value (not a cell) of the type, neither works, as for the built-in types: `t.label`
and `t.bump!` are errors, and `Item.label(t)` is the form.

## Names

An entry sharing a field's name is a compile error, so `t.title` and `Ticket.title` never compete,
and neither do a field read and the dot read on a cell.

## A type from another file

Its functions run in the file that declares it: a call is a message there. The code doesn't exist
in the importing file. A file can't add functions to a type it imports.

## Not in this pass

- **Purity isn't checked:** the mechanisms for knowing a function is pure don't exist yet. The
  block still holds functions only: a cell, a `!` function or a `.` function in it is a compile
  error.
- **Generic types:** a parameterised type with a block is a compile error until designed.
