---
created: 2026-12-07
---
# Design: `include` should copy a type's singleton into the actor that uses it

Not part of the current peer-sync phase, which uses core types and tuples only. It stands on its
own: any actor using another file's type.

Note: `notes/peers-and-types-2026-12-07.md`, "A local copy of a type's singleton". Prior art:
`notes/actorization-bundling-2026-05-15.md` ("bundle location follows actor location", and its
selective `*List(...) with { sort, filter }`).

Today: a type's namespace functions run in the file that declares it
(`notes/type-namespaces-settled-2026-11-27.md`). A call from another file is a message there,
once `a-type-namespace-from-another-file` is built.

Expect: (the user, 2026-12-07) an actor, or a scope in one, can override a type's bundled singleton
and run its helpers locally, so it doesn't pay a message per call. The typical form is an
`include` (or `import`) that duplicates the remote declaration here, possibly selectively.

Decide, with these leanings:
- A copy behaves as the original does, since a namespace is pure functions with no state
  (`check-that-a-type-namespace-function-is-pure` would guarantee it). Only where it runs changes.
- The copy keeps the type's name, so values made by either are one type.
- A `use` path in the copied code resolves from its source file.
- Selective: the named functions and those they call, transitively.
- The source must be at hand at build: the app's own file, or a library on disk. A peer's code is
  never fetched.
- The keyword: `include` (it says the code is duplicated here) over `import`. Neither is reserved
  today.
- A hand-written override (a scope's own functions for a type, the shape unchanged), with
  `include` as its copying case.
