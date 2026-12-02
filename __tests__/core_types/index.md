# Core Types

LLM orientation: this directory tests scalar and aggregate runtime behavior.
Use it for examples involving literals, lists, structures, text, numbers, null,
and built-in methods.

## Tested Areas

- `Integer`, `Decimal`, `Float`, `Text`, `Boolean`, and `null`.
- `Blob` and blob methods.
- `List` construction, validation, methods, prepending, and empty-list behavior.
- `Object` rest binding, destructuring, indexing, and literals.
- Text interpolation and grapheme-aware text behavior.
- Fenced text (`fenced_text.test.js`), below.
- Type indexing and literal type inference.
- A builtin namespace called by name (`Text.upper(…)`) answers only its own
  methods, unless the file binds that name itself (`namespace_methods.test.js`).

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

- A `-` fence is raw text. It closes on a `-` fence of exactly the opener's length, so it
  can hold other dash lines.
- An `=` fence has the double-quoted string's escapes and `#{}`, and `\` before a line break
  joins the lines. It closes on any `=` fence.
- The text starts on the line after the opener. The closing fence is alone on its line, and
  its column is the baseline: that much indentation is removed from each line. A line
  indented less is a compile error.
- The final line break is not part of the text; a blank line before the closing fence gives
  one.
- A fence that doesn't start its line is text (`doc = ---`, `f(---`). One that starts a line
  is text when the line before ends in an operator that owes a value (`a +`, or `x =`), and a
  block comment everywhere else, inside brackets too.
- `===` is a fence, never an operator.

## Method Guides

- [Core Type Methods](methods.md)
- [Text Methods](text_methods.md)
- [List Methods](list_methods.md)
- [Blob Methods](blob_methods.md)

## LLM Rules

- Use `List[Integer]`, `List[Text]`, etc. for typed lists.
- Empty lists are tested as `[]` at source level.
- Use `Object` for rest payloads such as `(...args Object) -> `.
- Prefer explicit casts such as `as Integer` when the example needs a stable
  reply type.
- Check specific method tests before inventing method names.
