---
created: 2026-12-26
---
# `List()` compiles, and is not defined when it runs

Found working `map-type-package`; on main too.

notes/map-and-collection-literals-2026-12-26.md: "`Map()` is the empty Map too, as `List()` is
the empty List." `xs *List[Integer] = List()` compiles, and on js its init throws
`ReferenceError: List is not defined`: it's taken for a call of a function named `List`.
`Map()` is lowered by the parser to the empty Map literal (src/parser.js); `List()` isn't.

Want: `List()` the empty List, typed as `[]` is (by a slot, a param, a declared reply or `as`,
refused elsewhere), with front tests and a runtime test on every target.
