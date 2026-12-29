---
created: 2026-12-26
---
# Decide: which values besides a List compose a type, refused at rest?

From `a-collection-literal-of-mixed-elements-at-rest-needs-a-declared-type`.

Today (the default that ticket took): the compiler composes only a List's element, where a List
literal's elements are of more than one type or a put (`append`, `prepend`, `replace`'s new element,
`concat`) adds what the element doesn't hold. notes/map-and-collection-literals-2026-12-26.md, "How
a collection literal is typed".

Expect: not decided.

Decide:
- An `if` whose branches differ: today `x = if (c) 1 else "a"` compiles, `x` an `Integer | Text`. Is
  that union composed (refused at rest), as `[1, "a"]` is?
- A put of null: today `List.append(ints, null)` is refused ("A List[Integer] holds no null"), even into
  a slot that holds null (`xs List[Integer?] = List.append(ints, null)`), while a put of a Text
  composes in transit. Does null compose into `?` in transit, as in a literal (`[1, null]`)?
- A Map literal, once `map-type-package` lands: the same rule for its keys and values.
