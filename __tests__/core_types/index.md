# Core Types

LLM orientation: this directory tests scalar and aggregate runtime behavior. Use it for examples involving literals, lists, structures, text, numbers, null, and built-in methods.

## Tested Areas

- `Integer`, `Decimal`, `Float`, `Text`, `Boolean`, and `null`.
- `Blob` and blob methods.
- `List` construction, validation, methods, prepending, and empty-list behavior.
- Tuples: rest binding, destructuring, indexing, and literals.
- Text interpolation and grapheme-aware text behavior.
- Fenced text ([`fenced_text.test.js`](fenced_text.test.js)) and live text ([`live_text.test.js`](live_text.test.js), [`live_text_values.test.js`](live_text_values.test.js), [`live_text_cells.test.js`](live_text_cells.test.js)), below.
- Type indexing and literal type inference.
- A builtin namespace called by name (`Text.upper(…)`) answers only its own methods, unless the file binds that name itself ([`namespace_methods.test.js`](namespace_methods.test.js)).

## Fenced Text

A fence where a value is expected is a text literal: a line of three or more `-` or `=`.

```brevity
raw = ---
  \ and #{this} are literal
  ---

live = ===
  Hello #{name}.\n
  ==========

joined Text = "a" +
  ---
  the fence starts its own line when the line before owes a value
  ---
```

- A `-` fence is raw text. It closes on a `-` fence of exactly the opener's length, so it can hold other dash lines.
- An `=` fence has the double-quoted string's escapes, `#{}` and `{{ }}`, and `\` before a line break joins the lines. It closes on any `=` fence.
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
- `\{{` writes a literal `{{`; an unclosed `{{` is an error. A string in a hole is a string: `{{ "}}" }}` closes at its last `}}`.

## Method Guides

- [Core Type Methods](methods.md)
- [Text Methods](text_methods.md)
- [List Methods](list_methods.md)
- [Blob Methods](blob_methods.md)

## LLM Rules

- Use `List[Integer]`, `List[Text]`, etc. for typed lists.
- Empty lists are tested as `[]` at source level.
- A rest payload is untyped, `(...args) -> `. A shape such as `(Integer, k: Text)` types only a function's args and reply; a name holding a tuple is bound untyped, or typed by a `term`.
- Prefer explicit casts such as `as Integer` when the example needs a stable reply type.
- Check specific method tests before inventing method names.
