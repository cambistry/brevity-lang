---
created: 2026-12-09
---
# A checked-in matrix of reply shapes, compiled on every target

Follow-up of `no-type-is-a-compile-error-everywhere` (2026-12-09).

Today: the check that every reply's value is typed meets every reply in the language, and the
typing behind it is spread over several typers (`valueTypeOf`, `inferType`, each target's own
env). That ticket went back from review four times, each for a valid shape the suite didn't have:
a rest param's element, a published constructor param, `reduce`, a lambda local's captured name.
Each round was found by a throwaway probe script (the worker's 178 shapes, the review's 60), and
each script lacked the next round's axis.

Want: the matrix as a test in the suite, generated, compiled (not run) on js, erlang and rust:

- each way a value is read: a literal, a cell, a published param, a call (own, public, on an
  instance, a lambda local, a function value), an element, `List.first`/`size`, a field of a term
  and of anything, a keyword value (`reduce`, `over`, `once`, an `if`);
- through each holder: an untyped bind at file level and in a body, a typed name, a param (of a
  class, a List, a term, `Anything`, `Actor`, a rest param), a cell, a captured name;
- each written bare (`return v`), named (`return k: v`), as a function's whole value (`{ v }`) and
  bound first;
- each in a handler, a private function, a class's function, and a lambda local (unbraced and
  braced `return`).

A shape that should be refused is listed with its error; every other compiles. A new axis is one
line. The lists in that ticket's Answered sections and reviews are the start.
