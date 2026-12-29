---
created: 2026-12-16
---
# Decide: whether a tuple of functions can be called wherever it stands

Today: `overloads-are-tuples-b-the-semantics`, which this follows up, made a call of a name bound
once to a tuple of functions (`h = (&f, &g); h(1)`, in a body or a file) try its slots in order. It
does so by lowering the call to a hidden overload of the slots' clauses, so it needs the slots where
the call is compiled. A tuple of functions reached any other way, then called, isn't dispatched:
replied by a function, held in a cell, a field of a term, an element of a List, a name bound to it
twice.

Expect: not decided.

## Work

- Decide: whether a call of such a tuple dispatches at run time (the tuple's slots tried in
  order, by their tags), or is refused where its slots aren't known.
- Runtime tests on every target, or the refusal's test.
