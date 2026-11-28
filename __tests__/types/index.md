# Types

LLM orientation: this directory is the current test-backed source for Brevity's
type declaration and type-value work.

## Current Syntax

Declare a type:

```brevity
type Point(Integer, Integer)
```

Construct a value:

```brevity
p Point = Point(1, 2)
```

Read positional fields by destructuring, named fields by name:

```brevity
type Pair(x: Integer, y: Integer)
@first = {
  (a, b) = Point(7, 8)
  return result: a
}
@get_x = () -> result: Pair(x: 7, y: 8).x
```

Give a type functions, reached through the type (`type_namespaces.test.js`):

```brevity
type Item(count: Integer) {
  bump = (i Item) -> Item(count: i.count + 1)
  label = (i Item) -> "n=#{i.count}"
}
x = Item.label(Item(count: 1))
:label = Item
i *Item = Item(count: 0)
i.bump!          // i <- Item.bump(i): an entry that takes the type and gives it back
y = i.label      // Item.label(i), on a cell only
```

A one-field type presents itself as other types (`type_namespaces.test.js`):

```brevity
type Lines(Text) {
  self as List[Text] = (text) -> Text.split(text, "\n")
}
xs List[Text] = Lines("a\nb")   // through the List presentation
(text) = Lines("a")              // the stored value
```

And a cell of it takes writes of another type through `self set`, chosen by the value's type:

```brevity
type Lines(Text) {
  self set = (lines List[Text]) -> List.join(lines, "\n")
  self set = (text, n Integer) -> Text.repeat(text, n)   // the current value first
}
ls *Lines = Lines("a")
ls <- ["x", "y"]       // Lines("x\ny"); a set that fails fails the write
```

Use unions:

```brevity
value Integer | Text = 1
maybe Text | null = null
```

## Tested Areas

- Type declaration parsing and validation.
- Type construction: positional args fill positional fields, named args named fields.
- Field access on typed values (named fields only).
- Type equality and tag-aware comparison.
- Type destructuring, including optional fields and fallback.
- Type wire format with `authority Name` tags.
- Cross-module type references such as `Geom::Point`.
- Type coercion, dependencies, matching, unions, and actorization.

## Wire Notes

- Tagged type values use `authority Name` tags in `ty`.
- A typed value travels as a list: its positional values, then its present
  named values in one trailing object. Absent named fields are omitted.

## LLM Rules

- Use `type Name(...)` for type declarations.
- Use `Name(args)` for value construction.
- Do not confuse values with actors. A `Point(1, 2)` is a value; `*Point(1, 2)`
  is an actor with the same shape.
- Field access on type values is local, not a CAM message hop.
- Use `*Name(args)` when constructing an actor rather than a value.
