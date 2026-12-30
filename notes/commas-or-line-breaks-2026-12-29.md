# Commas or line breaks between a bracket's items, never both (2026-12-29)

Refines notes/comments-and-fenced-text-2026-12-02.md ("inside brackets a line break separates
items"): that holds, and a bracket chooses one separator for all its items.

## Decision (the user, 2026-12-29)

Inside parens or square brackets, items are separated by commas or by line breaks, all or nothing:

```brevity
term Game(
  Boolean = false
  turn: Integer?
  name: Text
)

term Game(
  Boolean = false,
  turn: Integer?,
  name: Text,          \ a trailing comma, as ever
)
```

Some lines with a comma and some without is an error:

```brevity
term Game(
  Boolean = false,
  turn: Integer?
  name: Text
)
```

A trailing comma stays allowed after the last item where commas separate.

## Why

- A comma left out of one line is a typo the parser can name, not a second spelling of the
  same list.
- One rule for every bracket: decided in one place in the parser, never once a list kind.

## Answered (the user, 2026-12-29)

- A line holding several items in a list separated by line breaks (`a, b` then `c`): mixed, an
  error. A list of lines has no comma at its level. Commas inside one of its items are the
  item's: a clause's bare params (`0, y -> y`), a nested bracket's.
- A trailing comma after the last line of a list separated by line breaks: mixed, an error.

## Scope

Every list in parens or square brackets: a term's fields, a header's entries, a call's args, a
function's and a constructor's params, a List, a tuple (replied, held, or a value), a List's and a
tuple's destructure, a type's slots, a function type's inputs, an overload's clauses. Braces
(`{ … }`, a body, an interface or a Map) are out of scope, as are lists in no bracket (a term's
lineal fields, a bare tuple).
