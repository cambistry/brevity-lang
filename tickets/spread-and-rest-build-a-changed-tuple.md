---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/spread-and-rest-build-a-changed-tuple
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


## Review (the user, 2026-12-07)

- A named rest takes the positionals: confirmed, as built.
- What spreads: a tuple; a List, its elements into positional slots (`(...xs, z: 3)` with
  `xs = [1, 2]` is `(1, 2, z: 3)`). A value of a core type that isn't a collection (Integer,
  Boolean, …) doesn't spread: a compile error. A type may later spread in a way of its own (Text
  into characters); none does yet.
- The merge stays at runtime for now; to revisit as slots at compile time where shapes are known
  (a List's spread can't be).

On the branch (`881fdccc`), `(...n, z: 3)` with `n Integer` and `(...xs, z: 3)` with
`xs List[Integer]` both compile, untested. On js, `BvObject.pack` takes an untagged array's
elements as positionals (a List spreads as wanted, by accident) and a number as a named part
(wrong, silently). Wanted before it's accepted: the compile error for a non-collection spread,
and a List's spread tested on js, erlang and rust.
