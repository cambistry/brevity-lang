---
created: 2026-11-27
---
# Design: a view type passed to a parameter

From `notes/file-views-and-codecs-2026-11-27.md`, open question "A projection at a parameter".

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
