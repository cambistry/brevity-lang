# Core Types

LLM orientation: this directory tests scalar and aggregate runtime behavior. Use it for examples involving literals, lists, structures, text, numbers, null, and built-in methods.

## Tested Areas

- `Integer`, `Decimal`, `Float`, `Text`, `Boolean`, and `null`.
- `Blob` and blob methods.
- `List` construction, validation, methods, prepending, and empty-list behavior.
- `Map` literals, their functions, order, equality and wire form ([`map_methods.md`](map_methods.md)).
- Tuples: rest binding, destructuring, indexing, and literals.
- Text interpolation and grapheme-aware text behavior.
- Fenced text ([`fenced_text.test.js`](fenced_text.test.js)) and live text ([`live_text.test.js`](live_text.test.js), [`live_text_values.test.js`](live_text_values.test.js), [`live_text_cells.test.js`](live_text_cells.test.js)), below.
- Type indexing and literal type inference.
- A builtin namespace called by name (`Text.upper(…)`) answers only its own methods, unless the file binds that name itself ([`namespace_methods.test.js`](namespace_methods.test.js)).

## Fenced Text

A fence where a value is expected is a text literal: a line of three or more `-` or `=`.

```brevity
name = "Ada"
raw = ---
  \ and #{this} are literal
  ---

live = ====
  Hello #{name}.\n
  ===
  ====

joined Text = "a" +
  ---
  the fence starts its own line when the line before owes a value
  ---
```

- A `-` fence is raw text.
- An `=` fence has the double-quoted string's escapes, `#{}` and `{{ }}`, and `\` before a line break joins the lines.
- Either closes on a fence of its kind and exactly the opener's length, so it can hold a fence of another length.
- The text starts on the line after the opener. The closing fence is alone on its line, and its column is the baseline: that much indentation is removed from each line. A line indented less is a compile error.
- The final line break is not part of the text; a blank line before the closing fence gives one.
- A fence that doesn't start its line is text (`doc = ---`, `f(---`). One that starts a line is text when the line before ends in an operator that owes a value (`a +`, or `x =`), and a block comment everywhere else, inside brackets too.
- `===` is a fence, never an operator.

## Live Text

A `""` literal or `=` fenced text with a `{{ expr }}` hole is live text (`&Text`): one hole makes the whole string live, and its `#{ }` parts are read once.

```brevity
n *Integer = 0
label = "Count: {{ n }}"
@show = () -> <p>{{ label }}</p>
@now = {
  t Text = label
  return t
}
```

- It is a hole closure at the actor's level, as an element's `{{ }}` is, and replays to its subscribers when a cell it reads changes.
- Written in an element's content or attribute, or named there by a hole, the host subscribes to it. Bound to a name, a read of the name as `Text` reads it once.
- A hole reads only its actor's state: one that reads a local is an error. At the actor's level a string is made once, as the actor starts, its `#{ }`s read then. Made in a function, it is made at each call and is its parts: its text, each `#{ }` read as it's made, and each `{{ }}` a hole of its own, the same for every making. Each making is its own value: making another doesn't touch it ([`live_text_snapshots.test.js`](live_text_snapshots.test.js)).
- Text joined with live text is live: `label + "!"`, `"a {{ n }}" + b`.
- A class's `&Text` param subscribes to one passed to it, written in place or by name, as to a cell ([`live_text_values.test.js`](live_text_values.test.js)).
- A function whose whole body is a live string replies its parts: its text and its holes' addresses, tagged by position (`Text`, `&Text`); a caller subscribes to the holes and joins them. In its actor, a call of it read as `Text` is its parts joined. Its `#{ }`s may read its params; its holes may not. Written in an element's content, a call of one with no params, or one written in place, is its parts there.
- Published, `@label = "Count: {{ n }}"` (or `@label &Text = …`) is a derived cell: a read answers its text now, and `$sub` to `:label` hears each change ([`live_text_cells.test.js`](live_text_cells.test.js)).
- A function's `&Text` param takes one, written in place, by name or replied, as it takes a cell passed bare: each read of the param is its value now, a `$get` to each hole ([`live_text_values.test.js`](live_text_values.test.js)).
- Declared `Text` or `*Text`, it is an error. Anywhere else it's written as a value (a function's param of another type, a value in a structure), it is an error.
- `\{` writes a literal `{`, so `\{\{` writes `{{`; an unclosed `{{` is an error. A string in a hole is a string: `{{ "}}" }}` closes at its last `}}`.

## Method Guides

- [Core Type Methods](methods.md)
- [Text Methods](text_methods.md)
- [List Methods](list_methods.md)
- [Blob Methods](blob_methods.md)

## Test Files

Also tested here, each file by its first `describe`:

- [`blob.test.js`](blob.test.js): Blob — declaration and return
- [`blob_reply.test.js`](blob_reply.test.js): A reply `as Blob` is a Blob where it is called
- [`blob_wire.test.js`](blob_wire.test.js): a Blob on the wire
- [`blob_wire_malformed.test.js`](blob_wire_malformed.test.js): a Blob that isn't base64, in a request
- [`composed_lists.test.js`](composed_lists.test.js): a composed List, its type written
- [`decimal.test.js`](decimal.test.js): Decimal addition
- [`element_index.test.js`](element_index.test.js): a function given the element's index
- [`empty_list_and_null.test.js`](empty_list_and_null.test.js): the empty List and null
- [`empty_pattern.test.js`](empty_pattern.test.js): a Text, grapheme Text or Blob method given `""` as its pattern
- [`float.test.js`](float.test.js): Float addition
- [`grapheme_text.test.js`](grapheme_text.test.js): GraphemeText via DI — a constructor document
- [`integer.test.js`](integer.test.js): Integer addition
- [`list.test.js`](list.test.js): List construction + destructure
- [`list_args.test.js`](list_args.test.js): a list arg from the wire
- [`list_functions.test.js`](list_functions.test.js): List.map, filter, find, sum
- [`list_sort.test.js`](list_sort.test.js): List.sort by a function
- [`list_tags.test.js`](list_tags.test.js): a List replied, in a file that declares a type
- [`list_validation.test.js`](list_validation.test.js): element-position arg checks (contains / index_of / before / after)
- [`null.test.js`](null.test.js): null literal
- [`number_lexeme.test.js`](number_lexeme.test.js): a number replied and received by its lexeme
- [`object_arg_wire.test.js`](object_arg_wire.test.js): a term's value in an arg
- [`object_has.test.js`](object_has.test.js): a tuple holding null, sent and received
- [`object_names.test.js`](object_names.test.js): a tuple's names, sorted on the wire
- [`object_put_get.test.js`](object_put_get.test.js): a tuple's fields by name, and keyed state
- [`object_reply_built.test.js`](object_reply_built.test.js): a tuple built in a reply
- [`object_reply_named.test.js`](object_reply_named.test.js): a tuple a reply holds, its named values
- [`several_values_spread.test.js`](several_values_spread.test.js): several values take the spread — runtime
- [`structure.test.js`](structure.test.js): structure — runtime
- [`structure_literal.test.js`](structure_literal.test.js): RHS object literal
- [`take_from_prepend.test.js`](take_from_prepend.test.js): take / from / prepend — runtime
- [`text_interpolation.test.js`](text_interpolation.test.js): text interpolation — runtime
- [`text_normalization.test.js`](text_normalization.test.js): Text is NFC where it enters a program
- [`text_of_a_call.test.js`](text_of_a_call.test.js): a Text function of a value a call gives
- [`tuple_held_reads.test.js`](tuple_held_reads.test.js): a held tuple read by its slots
- [`tuple_parens.test.js`](tuple_parens.test.js): parens build a tuple
- [`tuple_spread.test.js`](tuple_spread.test.js): spread and rest build a changed tuple
- [`tuple_wire_tag.test.js`](tuple_wire_tag.test.js): a tuple's tag
- [`type_indexing.test.js`](type_indexing.test.js): type indexing — runtime

## LLM Rules

- Use `List[Integer]`, `List[Text]`, etc. for typed lists.
- A List's element is composed where a literal's elements are of more than one type (`[1, "a"]`), or a put (`append`, `prepend`, `replace`'s new element, `concat`) adds what the element doesn't hold. A composed value passes in transit and where a type is written (`xs List[Integer | Text] = [1] |> List.append("a")`); at rest with no written type, a bind or a reply no header declares, it is refused. Null composes into `?`: `[1, null]` is a `List[Integer?]`. A union written anywhere is no composition (`composed_lists.test.js`; front: `__tests__/front/core_types/composed_lists.front.test.js`).
- Empty lists are tested as `[]` at source level.
- A rest param takes its type, and none compiles: gathering into a List is not built. A tuple is held by a destructure's rest, `...t = a, k: b`, typed by its source.
- Prefer explicit casts such as `as Integer` when the example needs a stable reply type.
- Check specific method tests before inventing method names.
