---
created: 2026-12-26
---
# A collection literal of mixed elements should need a declared type at rest

notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is typed". The empty
literal is `braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused`'s.

Today:
- `xs = [1, "a"]` compiles, its element type composed.
- `xs List[Integer | Text] = [1, 2, 3] |> List.append("a")` is refused: `List.append on
  List[Integer]: argument type Text is not compatible with element type Integer`.

Want:
- In transit, a value's type may be composed: each append above gives `List[Integer | Text]`,
  and the declared slot checks it, so that line compiles.
- At rest, a name with no written type refuses a type the compiler composed: `list = [1, "a"]`
  and `ys = List.append(ints, "a")` are refused, naming the composed type to declare.
- A reply with no declared type is at rest: `f = () -> List.append([1], "a")` needs
  `: List[Integer | Text]`.
- Null composes into `?`, no union: `list = [1, null]` is a `List[Integer?]`.
- A union written anywhere passes: `r = g()`, where `g` declares `List[Integer | Text]`.
- `front` tests of each.
