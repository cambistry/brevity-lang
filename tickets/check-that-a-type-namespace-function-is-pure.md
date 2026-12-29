---
created: 2026-11-27
---
# Check that a type namespace function is pure

Today: a type's namespace functions (a-type-declaration-carries-a-namespace-of-functions) are
meant to be pure, but nothing checks it beyond the block's ban on cells, `!` and `.` functions.

Expect: a namespace function reads no external mutable actor or cell except through its params, and
calls only pure functions (notes/type-namespaces-2026-11-25.md): a compile error when one reads a
cell or actor state, sends a message, or calls a function not known to be pure. Needs a notion of a
pure function first (ticket `document-pure-functions-in-the-service-document`), including for
core-type functions and for a type's functions in another file, which run there.
