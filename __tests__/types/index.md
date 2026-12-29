# Types

LLM orientation: this directory is the current test-backed source for Brevity's type declaration and type-value work.

## Current Syntax

Declare a type:

```brevity
term Point(Integer, Integer)
```

Construct a value:

```brevity
p Point = Point(1, 2)
```

A type's value is destructured from its spread, `...p`. Positional fields come out by position, every one accounted for (`x, ...` takes the first and leaves the rest). Named fields come out by name, any of them, in any order; a positional pattern can't reach them. A mixed type takes both at once ([`type_destructure.test.js`](type_destructure.test.js)):

```brevity
term Point(Integer, Integer)
term Pair(x: Integer, y: Integer)
term Mixed(Integer, label: Text)

@first = {
  x, y = ...Point(7, 8)                 \ positional fields, by position
  return result: x
}
@second = {
  :y = ...Pair(x: 7, y: 8)              \ named fields, by name, any subset
  return result: y
}
@get_x = () -> result: Pair(x: 7, y: 8).x   \ or read one named field
@both = {
  count, :label = ...Mixed(3, label: "hi")
  return :count, :label
}
```

A type's name applied to names, `Point(x, y)`, is a pattern: it opens a value of that type where it arrives, with no spread. It goes in a param's type slot, on a bind's left, or as a lambda's param. `_` skips a field and `...` leaves the rest, as in any destructure; named fields open by name. A lone pattern needs no parens, as a lone param doesn't; beside other params it takes them. A name written before the pattern binds the whole value too ([`type_patterns.test.js`](../destructure/type_patterns.test.js)):

```brevity
term Point(Integer, Integer) {
  @x = Point(x, _) -> x                          \ a lone pattern needs no parens
  @y = Point(_, y) -> y
}
term Label(Text, size: Integer = 1)

sum = (Point(x, y)) -> x + y                     \ in parens, as beside other params
first = (p Point(x, ...)) -> x                   \ p is the whole Point
sized = (Label(t, size: s)) -> "#{t}:#{s}"       \ named fields open by name
near = (p Point(x, y) = Point(0, 0)) -> x + y    \ with a default
@flip = (a Integer, b Integer) -> {
  Point(x, y) = Point(a, b)                      \ on a bind's left
  return Point(y, x)
}
sums List[Integer] = List.map([Point(1, 2)]) Point(x, y) -> x + y   \ a trailing lambda
```

A pattern takes only its own type: `Point(x, y) = s`, with `s` a `Size`, is a compile error, as is a pattern with more names than the type has fields.

A type's block is a singleton: its members follow an actor's rules. An `@` member is public, reached through the type; a bare one is protected and a `#` one private, reached only inside the block, where siblings are called by their bare names. Constants and destructures are members too; cells and writers are not ([`type_namespaces.test.js`](type_namespaces.test.js), [`type_block_members.test.js`](type_block_members.test.js); notes/a-type-s-block-is-a-singleton-2026-12-07.md):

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

A type presents itself as other types. An `as` takes the type's value, which it reads ([`type_namespaces.test.js`](type_namespaces.test.js)):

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

A typed read of a type's value, `x T = v` or `v as T`, is the whole value when it is a T, else the type's presentation as a T, else a compile error. A plain bind copies, and so does `(x) = v`: only a tuple unwraps ([`type_value_reads.test.js`](type_value_reads.test.js), [`type_destructure.test.js`](type_destructure.test.js)):

```brevity
p = Point(3, 4)
q = p                            \ a Point
(q) = p                          \ the same
t Text = p                       \ "3, 4", through the presentation
x Integer = p                    \ compile error: Point is no Integer, nor presents itself as one
x, y = p                         \ compile error: p is a Point, not a tuple
```

A type's fields are read only from its spread, `...v`: the stored fields, never a presentation, its names taking their types. A bind takes the one positional field, named ones left; a destructure accounts for every positional field, by a name, `_`, or a closing `...`. So a one-field type may present itself as its field's type and still read that field ([`spread_reads.test.js`](spread_reads.test.js); notes/a-type-value-destructures-only-by-spread-2026-12-05.md):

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

A view gives a type a property that can be read and replaced. It is two functions with one name: the get, `@body`, takes a value and returns part of it, and the put, `set @body`, takes a value and a replacement and returns a new value. Values don't change, so a put writes nothing. Which one runs depends on the call: `Doc.body(doc)` gets, `Doc.body(doc, "x")` puts.

On a cell the put becomes a write: `d.body <- v` stores `Doc.body(d, v)` back into `d`, and the automatic `d.body!(v)` does the same ([`type_views.test.js`](type_views.test.js)):

```brevity
term Doc(Text) {
  @body = (doc Doc) -> {                            \ the get: a Doc's body
    text Text = ...doc
    text
  }
  set @body = (doc Doc, body Text) -> Doc(body)    \ the put: a new Doc with this body
}

draft Doc = Doc("draft")
t Text = Doc.body(draft)               \ get: "draft"
final Doc = Doc.body(draft, "final")   \ put: a new Doc; draft is unchanged

d *Doc = Doc("draft")
@finish! = { d.body <- "final" }      \ d <- Doc.body(d, "final")
@redo! = { d.body!("again") }         \ the same, by the automatic !
```

What follows `<-` is the put's params after the current value, written as a call's args:

```brevity
term Span(from: Integer, to: Integer) {
  set @to = (s Span, by: Integer, times: Integer) -> Span(from: s.from, to: s.to + by * times)
}
sp *Span = Span(from: 1, to: 2)
sp.to <- by: 2, times: 3         \ sp <- Span.to(sp, by: 2, times: 3)
```

A named field may have a `set`, as `to` does; without one, `x.field <- v` is a compile error. The automatic `!` needs none: `x.field!(v)` replaces the field in a new value. A value (not a cell) has no `!`.

A view's part is a value of its own type, with its own views and fields. On a cell, a chain reads through each part, and a write puts back through each, from the last up, writing the cell once ([`view_chains.test.js`](view_chains.test.js)):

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

`t <| args` updates a cell through its type's `update`: the declared one, or the free one every type has, which replaces the fields given (positional by place, `_` keeping one; named by name) and keeps the rest. `T.update(v, …)` gives the new value; `t.update!(…)` writes it as `<|` does ([`type_update.test.js`](type_update.test.js)). A built-in scalar or a List has no update.

`<-` writes a part through its `set`. `!` takes the `set`, else a function of the part's type that takes and gives it, else, for a named field, replaces it. A part in the middle is put back by its `set`: a view needs one, and a named field without one is replaced. A put that fails fails the whole write, and the cell keeps its value.

Use unions:

```brevity
value Integer | Text = 1
maybe Text | null = null
also Text? = null          \ the same type: `T?` is `T | null`
```

`Anything` holds any value but null; `Anything?` holds null too. `x Anything = null` is refused as `x Integer = null` is, and an `Anything` param refuses a null as it arrives ([`anything_null.test.js`](anything_null.test.js)). `v as Anything` fails on a null as it runs. A bare `List` holds any element, null too: `List[Anything?]`. A null default is a nullable param's: `(a Integer = null)` is refused.

`?` binds to the type, tighter than `*` (`*Text?` is a cell of a nullable Text), and after a type argument only when it follows the bracket (`List[Text]?`). `List[Text?]` is a list of nullable Texts.

A field with a default may be omitted, and only one with a default: `term User(id: Text, nickname: Text = "")`. A default is a literal of the field's type, and a named field may take its type from it (`size: = 12`); a nullable field defaults to null unwritten (`nick: Text?`). An omitted field takes its default where the value is built and where it is decoded, so a value is whole; a null field is sent as null. Params work the same way: a nullable param defaults to null, unless a required positional follows it. Types show optional fields and params bracketed, required positional, `[optional positional]`, required named, `[optional named]`: `(Text, [Text], x: Integer, [y: Boolean]) -> ()` ([`type_optionality.test.js`](type_optionality.test.js)).

## Tuples

A tuple is positionals, then named fields, in parens: the bundle an argument list or a reply carries. Its type is its shape, written in the same form, and a shape types a function's args and reply, never a name: a name holds a value of a named type (`term Pair(Integer, Integer)`, then `o Pair`). `Tuple` names nothing. A bind takes one value, so a name holds a tuple only by its spread, `...p = …`, and a destructure takes it apart ([Destructuring](../destructure/index.md#holding-a-tuple), [`tuple_held.front.test.js`](../front/core_types/tuple_held.front.test.js)):

```brevity
@go = {
  ...p = (1, k: "a")    \ held: of the shape (Integer, k: Text)
  n, :k = p             \ taken apart
  return n
}
```

`q = (1, k: "a")` is a compile error: `'q' takes one value, and the named 'k' written for it is made and abandoned`.

`(5)` is `5`; `(k: 1)` is a tuple. A tuple travels by value and has no address: state that groups values takes a named type (`term Pos(x: Integer, y: Integer)`, `pos *Pos`). Keys computed at run time are Map's.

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

- Tagged type values carry an address tag in `ty`: `:Point` for the file's own type, `:~W:X` for one declared in a protected class `W`, `./svc:Point` for another service's.
- A typed value travels as a list: its positional values, then its named values in one trailing object (a lone value is itself, named values alone their object). A value is whole: every field is sent, a null one as null.

## Test Files

Also tested here, each file by its first `describe`:

- [`bang_name_enforcement.test.js`](bang_name_enforcement.test.js): bang enforcement — type reference fields
- [`block_binds.test.js`](block_binds.test.js): binds in a block
- [`checks_meet_types.test.js`](checks_meet_types.test.js): a bind checked against its value's type
- [`cross_module_ref_fields.test.js`](cross_module_ref_fields.test.js): cross-module type with reference fields
- [`empty_body_param_check.test.js`](empty_body_param_check.test.js): a typed param of a public handler with an empty body
- [`held_actor_as.test.js`](held_actor_as.test.js): a typed bind of a name that may hold an actor
- [`if_values_of_cells_and_elements.test.js`](if_values_of_cells_and_elements.test.js): an if of cells, elements and literals
- [`interface_nested_fn_param.test.js`](interface_nested_fn_param.test.js): interface parser — nested function-type parameter
- [`lambda_param_inference.test.js`](lambda_param_inference.test.js): lambda param inference — C1 local type callback field
- [`lambda_ref_invocation.test.js`](lambda_ref_invocation.test.js): lambda ref invocation — service-hosted type callback field
- [`literal_into_type.test.js`](literal_into_type.test.js): a literal written where a wider type is declared
- [`anything_null.test.js`](anything_null.test.js): `Anything` and null — at run time
- [`null_guards.test.js`](null_guards.test.js): null guards — at run time
- [`nullable_reads.test.js`](nullable_reads.test.js): a nullable read — at run time
- [`reference_fields.test.js`](reference_fields.test.js): reference fields — grammar
- [`remote_send_results.test.js`](remote_send_results.test.js): remote send results
- [`reply_harvested_reads.test.js`](reply_harvested_reads.test.js): a harvested read replied by a handler
- [`reply_programs.test.js`](reply_programs.test.js): a reply after a guard or a write; of a call through a cell, a class or anything
- [`reply_reads.test.js`](reply_reads.test.js): a read replied by a handler
- [`reply_rendering.test.js`](reply_rendering.test.js): a reply's slot, by its tag, in each place
- [`scalar_actorization.test.js`](scalar_actorization.test.js): scalar actorization — *Integer state cell
- [`term_value_replies.test.js`](term_value_replies.test.js): a term value as a function's value
- [`type_actorization.test.js`](type_actorization.test.js): type actorization — *Point state cell
- [`type_coercion.test.js`](type_coercion.test.js): type coercion — runtime
- [`type_construction.test.js`](type_construction.test.js): type declaration — parser
- [`type_cross_module.test.js`](type_cross_module.test.js): type cross-module reference — Foo::Bar
- [`type_declaration.test.js`](type_declaration.test.js): type declarations + typed RHS
- [`type_dependency.test.js`](type_dependency.test.js): type dependency — interface extraction
- [`type_equality.test.js`](type_equality.test.js): type equality — Name(args) ==
- [`type_field_access.test.js`](type_field_access.test.js): type field access — value.field
- [`type_imports.test.js`](type_imports.test.js): type imports — interface parser captures `term Name(...)`
- [`type_in_actor.test.js`](type_in_actor.test.js): a type declared in a class
- [`type_interface.test.js`](type_interface.test.js): type interface — the document's types
- [`type_list_fields.test.js`](type_list_fields.test.js): a typed value's List fields on the wire
- [`type_matching.test.js`](type_matching.test.js): type matching — named params
- [`type_named_construction.test.js`](type_named_construction.test.js): named construction — parser
- [`type_reply_decode.test.js`](type_reply_decode.test.js): a typed reply from a class in the same file
- [`type_tag_translation.dom.test.js`](type_tag_translation.dom.test.js): type authority tag — perspective translation (browser)
- [`type_tuple_coercion.test.js`](type_tuple_coercion.test.js): a term is constructed
- [`type_union.test.js`](type_union.test.js): Type | null — valid syntax
- [`type_wire.test.js`](type_wire.test.js): type wire — outbound payload + ty
- [`type_wire_text.test.js`](type_wire_text.test.js): Text on the wire, in a message and an own call
- [`typed_uses_of_cells_elements_and_folds.test.js`](typed_uses_of_cells_elements_and_folds.test.js): typed uses of cells, elements and folds
- [`typed_uses_of_replies.test.js`](typed_uses_of_replies.test.js): typed uses of another actor's reply
- [`typing_pass.test.js`](typing_pass.test.js): a name refers to its binding
- [`union_param_guard.test.js`](union_param_guard.test.js): a guard in a handler of a union param
- [`untyped_if_bind.test.js`](untyped_if_bind.test.js): an untyped bind of an if
- [`value_types.test.js`](value_types.test.js): a bind's value typed for every target
- [`values_built_of_a_local_named_m.test.js`](values_built_of_a_local_named_m.test.js): a term built of a local named m
- [`wire_type_encoding.test.js`](wire_type_encoding.test.js): a type is an address

## LLM Rules

- Use `term Name(...)` for value type declarations.
- Use `Name(args)` for value construction.
- Do not confuse values with cells. A `Point(1, 2)` is a value; `*Point(1, 2)` is a cell holding one.
- Field access on type values is local, not a Wire message hop.
- Use `*Name(args)` when declaring a cell of the type rather than a value.
