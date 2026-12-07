---
created: 2026-12-07
---
# Spread and rest build a changed tuple

From `notes/tuple-is-a-form-2026-12-07.md` (the user, 2026-12-07): a changed tuple is built with
JavaScript's forms.

- `b = (...a, z: 3)`, `(...a, ...b)`: a spread wherever parens build a tuple (a bind, an argument,
  a reply, a list element). Today only a reply takes one (`return ...a, z: 3`); `b = (...a, z: 3)`
  fails "'...a' reads a value's fields as a bind or a destructure takes them".
- A name given twice: the last wins. Today a reply's clash is an error when it runs
  (`__tests__/core_types/object_names.test.js`, `@clash`); that test changes to expect the last.
  With known shapes it's settled at compile time.
- `:k, ...rest = a`: a named rest in a destructure binds every field not named, positionals
  included. Today it doesn't parse ("Expected a line break or ';' after a statement, got
  EQUALS").

Builds on `parens-build-a-tuple-in-an-argument-and-an-annotated-bind`; ahead of
`a-tuple-is-a-form-not-a-type`, whose tests can then drop literal-name `Tuple.put`.

## Blocked

Waits on `parens-build-a-tuple-in-an-argument-and-an-annotated-bind` (in Review) landing: it builds
on that ticket's parens tuples, shape types and `src/shape_holds.js`. Nothing done yet. Once it
lands: a worktree from `main`, and the work above.
