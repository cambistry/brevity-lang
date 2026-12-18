---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/commit/b713fdd8cabfb2a7ff17916905ded40cf528c93d
---
# A call of an empty overload no clause is appended to is unhandled

Follow-up of `overloads-are-tuples-a-the-paren-syntax` (design: `notes/overloads-are-tuples-2026-12-15.md`,
"`()` is a value wherever a value stands … calling it is `unhandled`").

```brevity
none (Integer) -> (Text) = ()       \ or = Function()
@none = (k Integer) -> {
  v Text = none(k)
  return v
}
```

Today it's refused: "Cannot bind result of 'none' — '()' is not a value" (the void-function check,
`checkVoidFunctionUsage` in src/validate.js, reads an empty overload as a void function). Let through,
no target emits a function for it: js and erlang fail the call by accident (no such function), and
rust doesn't build (`cannot find value 'none'`).

Want: an empty overload with no clause appended lowers to a function of its declared params whose
body is `NoMatch`, so the call is unhandled on every target, as an overload in parens with no
matching clause is (`@strict` in `__tests__/functions/clause_lists.test.js`). A public one
(`@nothing = ()`) is unhandled already.

## Superseded (2026-12-18)

The user decided otherwise after this was filed (`notes/overloads-are-tuples-2026-12-15.md`,
"A call that can never match is a compile error", 2026-12-16, accepting
`overloads-are-tuples-a-the-paren-syntax`): a local or file-level empty overload with no clause
ever added, called by name, is refused. `main` (2bfac507) does that, from b713fdd8, with tests
(`functions/clause_lists.test.js`): `none (Integer) -> (Text) = ()` and `= Function()` called are
"'none' is the empty overload, and no clause is added to it, so a call of it never matches: add
one, 'none << (…) -> …'"; a public `@nothing = ()` answers `unhandled`. Nothing to build: no
branch. In Review for Won't Do or Done, the user's call.
