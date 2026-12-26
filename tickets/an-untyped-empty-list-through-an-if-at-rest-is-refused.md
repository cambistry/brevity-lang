---
created: 2026-12-26
depends_on: braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused
---
# An untyped empty `[]` through an `if` at rest should be refused

From `braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused`'s review
(2026-12-26); on `main` too. notes/map-and-collection-literals-2026-12-26.md, "How a collection
literal is typed".

Today: `src/empty_lists.js` doesn't check an `if`'s branches ("an `if`'s branch is typed by where
the `if` stands"), so where nothing types the place the `if` stands, an empty `[]` with no element
type compiles:

```brevity
@a = () -> v: if (true) [] else []        \ compiles: a reply with no declared type
@b = {
  x = if (true) [] else []                \ compiles: a bind with no written type
  return v: x
}
```

Want:
- An `if` at rest (bound with no written type, replied with no declared reply), its branches
  checked as the value they stand for: one whose every branch is an untyped empty `[]`, or holds
  one, refused, as `list = []` is.
- `x = if (c) [] else [1]` decided: typed by the other branch, or refused as `[[], [1]]` is.
- Under a typed slot, a declared reply or `as`, the same `if` compiles.
- `front` tests of each.

## Blocked

Waits on `braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused` landing (in
Review): the check this extends, `src/empty_lists.js`, is on its branch only, not on `main`.

Nothing done yet. Next, once it lands:
- Extend `untypedEmpty` to an `IfExpr`'s branches (each branch's value, `if`s nested in them
  included), at the places `refuseUntypedEmptyLists` checks: a bind with no written type, a
  reply no header declares. By then `the-empty-list-check-walks-the-values-at-rest-by-one-walk`
  may have moved that walk to `src/at_rest.js` `eachAtRest`.
- `x = if (c) [] else [1]`: the default to confirm is refused, as `[[], [1]]` is (an empty
  literal is typed only by its slot, param, declared reply or `as`, never by a neighbour).
