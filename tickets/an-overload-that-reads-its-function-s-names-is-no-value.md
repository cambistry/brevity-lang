---
created: 2026-12-16
---
# An overload that reads its function's names is no value

Follow-up of `overloads-are-tuples-b-the-semantics`. A group in a body is lifted to a hidden
overload of the actor, and the names of the function it reads go along as leading args where it's
called. Used as a value, it has no such call, so it's refused:

```brevity
@go = (n Integer) -> {
  g = ((x Integer) -> x + n, else -> -1)
  h = &g      \ The overload 'g' reads 'n' of the function it's in, so it's called where it's bound, not passed as a value
  return h(1)
}
```

A lambda that reads its function's names is a value (a closure); an overload in parens should be
one too, by the same means.

## Work

- An overload in parens that reads its function's names is a value: bound, passed, replied.
- Runtime tests on every target.
