# `{{ }}` beyond element content — 2026-12-05

Settles what `scoped-styles-2026-11-09.md` left open ("`{{ }}` beyond element content:
attribute strings, string literals, and the `&Text` slot rule"). Decided with the user on
2026-12-05.

## Decisions

- **One rule for text.** A `{{ expr }}` hole is live wherever text is written: element
  content, a quoted attribute value, a `""` literal, and `=` fenced text (which reads as a
  `""` literal). A `-` fence stays raw, and a `{{` in a fenced comment is comment text.
- **A literal with a hole is a live `&Text`.** One hole makes the whole string live. `#{ }`
  stays the snapshot form, and one literal can mix both; a snapshot part is read once, as the
  string is made.
- **A published derived cell:** `@label &Text = "Count: {{ @count }}"` is a read-only
  reference cell, and `@label = "Count: {{ @count }}"` means the same (the type is
  inferred). `@label Text = "…{{ }}…"` and `@label *Text = "…{{ }}…"` are compile errors.
  `@label = -> "…"` stays a handler.
- **A function's reply:** `@template = -> "intro {{ pl }}"` replies a live `&Text`. A
  `&Text` slot subscribes to it. Coercing a `&Text` value to `Text` reads it once (a copy).
- **`<style>` children** take `&Text` as any element's children do
  (`List of (Text | &Text)`), so CSS can be live.
- **A hole's expression is lexed as an expression,** so a string in it is a string:
  `{{ "}}" }}` interpolates the two characters `}}`, and the hole ends at the `}}` that
  closes it.
- **Escapes:** a literal `{{` is written `\{{`, as in element content; an unclosed `{{` is
  an error.

## Quoted attribute values

A quoted attribute value is XML text, as element content is: the same holes, `#{ }` splices
and escapes (`\\`, `\{`, `\#{`). With a hole, the whole value is one hole closure; without
one, the splices are read once into a plain string.

A snapshot inside a live value can't be read only once: the closure re-runs the whole
string on each change. So a `#{ }` in a live value may not read a cell that changes (itself
or through a call); one that reads only values that never change is the same read once or
many times. An event handler attribute takes `{ … }`, not a quoted value with holes.

## Open

- A snapshot of a changing cell inside a live string: it needs the string's closure to
  capture the value read when the string was made.
