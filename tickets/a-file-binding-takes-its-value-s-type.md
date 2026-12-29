---
created: 2026-12-07
---
# Fix: a file binding doesn't take its value's type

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
