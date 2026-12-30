---
created: 2026-12-07
---
# Fix: a file binding doesn't take its value's type, so its reads and destructures are untyped

Found on `a-bind-of-a-value-nothing-types-is-a-compile-error`.

Problem: a bind in a body takes its value's type
(notes/untyped-binds-take-their-value-s-type-2026-12-02.md), but a file binding doesn't, unless its
value is an actor (`typeFileActorBindings`):

```brevity
plain = Text.split("a b", " ")     \ a List[Text], held as Anything
@go = (i Integer) -> {
  r = List.at(plain, i) ?? "?"     \ Anything, kept untyped
  return :r
}
```

The board has one (`kanban/bv/model/tickets.bv`, `plain`). Every read of such a binding is an
`Anything`, so nothing downstream of it is typed or checked.

Expect: a file binding given no type takes its value's, as a body's bind does.

## From `a-file-level-tuple-of-function-values-destructured-leaves-its-names-untyped` (merged 2026-12-29)

_Fix: a file-level tuple of function values, destructured, leaves its names untyped_

Found reviewing `overloads-are-tuples-a-the-paren-syntax`. The same on `main`.

Problem:

```brevity
dbl = (x Integer) -> x * 2
inc = (x Integer) -> x + 1
pairFile = (&dbl, &inc)
@go = (n Integer) -> {
  a, b = pairFile
  return a(n) + b(n)
}
```

Every target refuses it: "'b' needs a type: nothing gives its slot one. Write it: 'b T'". The same
tuple bound in the handler's body (`p = (&dbl, &inc)`, then `a, b = p`) or destructured directly
works today. Every name should be typed (`notes/every-name-is-typed-2026-12-08.md`); here the
file-level bind's type isn't carried to its destructure.

### Expect

- `a, b = pairFile` types `a` and `b` from the file-level tuple, every target; a runtime test.

## Merged from

- `a-file-level-tuple-of-function-values-destructured-leaves-its-names-untyped`

Each holds its own history. Title before the merge: _Fix: a file binding doesn't take its value's type_.
