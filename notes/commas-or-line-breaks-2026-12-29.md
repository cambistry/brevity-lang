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

## Open

- A line holding several items in a list separated by line breaks (`a, b` then `c`): allowed, or
  mixed?
- A trailing comma after the last line of a list separated by line breaks: allowed, or mixed?
- Braces (`{ … }`, a body or an interface) are out of scope here.
