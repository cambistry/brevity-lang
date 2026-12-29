---
created: 2026-11-27
---
# Design: a view type passed to a parameter

From `notes/file-views-and-codecs-2026-11-27.md`, open question "A projection at a parameter".

The question:

```brevity
type Lines(Text) { as List[Text] = (ls) -> … }

ls = Lines("a\nb")
map(ls) (l) { … }     // is ls taken as its List[Text] presentation?
over(ls) (l) { … }
count(ls)             // count = (t Text): is ls under-destructured to its Text?
```

Today: a typed bind reads through a type's `as`. An `as` in an argument passes the projection
(`map(ls as List[Text])`, `an-as-in-an-argument-does-not-project`, finished).
`notes/a-type-s-value-under-destructure-and-as-2026-11-28.md` makes a typed bind of the first
field's type an under-destructure.

Decide: whether a parameter typed `List[Text]` takes a `Lines` through its `as List[Text]` with
no `as` written, whether a `Text` parameter under-destructures one as a typed bind would, and so
whether iteration needs any protocol beyond `as`.

## Decided (2026-11-30)

Expect:

- **A parameter typed with a type's `as` presentation takes it implicitly:** a `List[Text]`
  param takes a `Lines` through its `as List[Text]`, so `map(ls)`, `over(ls)` and
  `size(ls)` need no `as`.

## Open

Expect: not decided.

- **A `Text` param and a `Lines` arg** (under-destructure, as `t Text = ls` reads the field):
  `count = (t Text) -> Text.size(t)`, `count(ls)` gives 3, or is a compile error asking for
  `count(ls as Text)`?
- **Overloads:** with `f = (t Text) -> "text"` and `f << (xs List[Text]) -> "list"`, both clauses
  accept a `Lines`. Which wins?
