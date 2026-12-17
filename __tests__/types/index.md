# Types

LLM orientation: this directory is the current test-backed source for Brevity's
type declaration and type-value work.

## Current Syntax

Declare a type:

```brevity
term Point(Integer, Integer)
```

Construct a value:

```brevity
p Point = Point(1, 2)
```

Read positional fields by destructuring, named fields by name:

```brevity
term Pair(x: Integer, y: Integer)
@first = {
  a, b = ...Point(7, 8)
  return result: a
}
@get_x = () -> result: Pair(x: 7, y: 8).x
```

A type's block is a singleton: its members follow an actor's rules. An `@` member is public,
reached through the type; a bare one is protected and a `#` one private, reached only inside
the block, where siblings are called by their bare names. Constants and destructures are
members too; cells and writers are not (`type_namespaces.test.js`, `type_block_members.test.js`;
notes/a-type-s-block-is-a-singleton-2026-12-07.md):

```brevity
term Item(count: Integer) {
  @limit = 10
  step = 2
  @bump = (i Item) -> Item(count: capped(i.count + step))
  @label = (i Item) -> "n=#{i.count}"
  capped = (n Integer) -> if (n > limit) limit else n
}
x = Item.label(Item(count: 1))
k = Item.limit
:label = Item
i *Item = Item(count: 0)
i.bump!          \ i <- Item.bump(i): an entry that takes the type and gives it back
y = i.label      \ Item.label(i), on a cell only
z = Item.capped(3)               \ compile error: 'capped' is protected to the block
```

A type presents itself as other types. An `as` takes the type's value, which it reads
(`type_namespaces.test.js`):

```brevity
term Lines(Text) {
  as List[Text] = (lines) -> {
    text = ...lines
    Text.split(text, "\n")
  }
}
term Point(Integer, Integer) {
  as Text = (point) -> {
    x, y = ...point
    "#{x}, #{y}"
  }
}
xs List[Text] = Lines("a\nb")   \ through the List presentation
t Text = Point(3, 4)             \ "3, 4"
```

A typed read of a type's value, `x T = v` or `v as T`, is the whole value when it is a T, else
the type's presentation as a T, else a compile error. A plain bind copies, and so does `(x) = v`:
only a tuple unwraps (`type_value_reads.test.js`, `type_destructure.test.js`):

```brevity
p = Point(3, 4)
q = p                            \ a Point
(q) = p                          \ the same
t Text = p                       \ "3, 4", through the presentation
x Integer = p                    \ compile error: Point is no Integer, nor presents itself as one
x, y = p                         \ compile error: p is a Point, not a tuple
```

A type's fields are read only from its spread, `...v`: the stored fields, never a presentation,
its names taking their types. A bind takes the one positional field, named ones left; a
destructure accounts for every positional field, by a name, `_`, or a closing `...`. So a
one-field type may present itself as its field's type and still read that field
(`spread_reads.test.js`; notes/a-type-value-destructures-only-by-spread-2026-12-05.md):

```brevity
term Label(Text) {
  as Text = (label) -> {
    raw = ...label               \ the stored Text
    "<#{raw}>"
  }
}
t Text = Label("hi")             \ "<hi>"
r = ...Label("hi")               \ "hi"
a, b = ...Point(3, 4)            \ Integer, Integer
x, _ = ...Point(3, 4)            \ the first field
x = ...Point(3, 4)               \ compile error: Arity mismatch, two positional fields
```

A view is an entry and its put, `set @name`. A put takes the value, then what is set, and gives a
new value; on a cell, `x.name <- p` writes through it (`type_views.test.js`):

```brevity
term Doc(Text) {
  @body = (doc Doc) -> {
    text Text = ...doc
    text
  }
  set @body = (doc, body Text) -> Doc(body)
}
doc2 = Doc.body(Doc("a"), "b")   \ a new value, nothing written
d *Doc = Doc("a")
d.body <- "b"                    \ d <- Doc.body(d, "b")
d.body!("b")                     \ the same, by the automatic !
```

What follows `<-` is the put's params after the current value, written as a call's args:

```brevity
term Span(from: Integer, to: Integer) {
  set @to = (s Span, by: Integer, times: Integer) -> Span(from: s.from, to: s.to + by * times)
}
sp *Span = Span(from: 1, to: 2)
sp.to <- by: 2, times: 3         \ sp <- Span.to(sp, by: 2, times: 3)
```

A named field may have a `set`, as `to` does; without one, `x.field <- v` is a compile error.
The automatic `!` needs none: `x.field!(v)` replaces the field in a new value. A value (not a
cell) has no `!`.

A view's part is a value of its own type, with its own views and fields. On a cell, a chain
reads through each part, and a write puts back through each, from the last up, writing the
cell once (`view_chains.test.js`):

```brevity
term Meta(status: Text, created: Text) {
  set @status = (m Meta, s Text) -> Meta(status: "#{s}!", created: m.created)
}
term Doc(Text) {
  @meta = (d Doc) -> Meta(…)
  set @meta = (d Doc, m Meta) -> Doc(…)
}
d *Doc = Doc("…")
s Text = d.meta.status           \ Meta's status of Doc.meta(d)
d.meta.status <- "done"          \ Meta's set status, then Doc's set meta, then d is written
d.meta.created!("mon")           \ created replaced in a new Meta, then Doc's set meta
```

`t <| args` updates a cell through its type's `update`: the declared one, or the free one
every type has, which replaces the fields given (positional by place, `_` keeping one; named by
name) and keeps the rest. `T.update(v, …)` gives the new value; `t.update!(…)` writes it as `<|`
does (`type_update.test.js`). A built-in scalar or a List has no update.

`<-` writes a part through its `set`. `!` takes the `set`, else a function of the part's type
that takes and gives it, else, for a named field, replaces it. A part in the middle is put back
by its `set`: a view needs one, and a named field without one is replaced. A put that fails
fails the whole write, and the cell keeps its value.

Use unions:

```brevity
value Integer | Text = 1
maybe Text | null = null
also Text? = null          \ the same type: `T?` is `T | null`
```

`?` binds to the type, tighter than `*` (`*Text?` is a cell of a nullable Text), and after a type
argument only when it follows the bracket (`List[Text]?`). `List[Text?]` is a list of nullable
Texts.

A field with a default may be omitted, and only one with a default: `term User(id: Text, nickname:
Text = "")`. A default is a literal of the field's type, and a named field may take its type from
it (`size: = 12`); a nullable field defaults to null
unwritten (`nick: Text?`). An omitted field takes its default where the value is built and where
it is decoded, so a value is whole; a null field is sent as null. Params work the same way: a
nullable param defaults to null, unless a required positional follows it. Types show optional
fields and params bracketed, required positional, `[optional positional]`, required named,
`[optional named]`: `(Text, [Text], x: Integer, [y: Boolean]) -> ()` (`type_optionality.test.js`).

## Tested Areas

- Type declaration parsing and validation.
- Type construction: positional args fill positional fields, named args named fields.
- Field access on typed values (named fields only).
- Type equality and tag-aware comparison.
- Type destructuring, including defaulted fields and fallback.
- Type wire format with address tags (`:Point`, `./svc:Point`).
- Cross-module type references such as `Geom::Point`.
- Type coercion, dependencies, matching, unions, and actorization.

## Wire Notes

- Tagged type values carry an address tag in `ty`: `:Point` for the file's own
  type, `:~W:X` for one declared in a protected class `W`, `./svc:Point` for another service's.
- A typed value travels as a list: its positional values, then its named values
  in one trailing object (a lone value is itself, named values alone their object).
  A value is whole: every field is sent, a null one as null.

## LLM Rules

- Use `term Name(...)` for value type declarations.
- Use `Name(args)` for value construction.
- Do not confuse values with cells. A `Point(1, 2)` is a value; `*Point(1, 2)`
  is a cell holding one.
- Field access on type values is local, not a Plover message hop.
- Use `*Name(args)` when declaring a cell of the type rather than a value.
