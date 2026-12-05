---
created: 2026-12-02
---
# Reactive holes `{{ }}` in text literals: `""` and `=` fenced text

`{{ expr }}` is the reactive hole in element content only (notes/scoped-styles-2026-11-09.md,
decided 2026-11-10). In a double-quoted string, and so in `=` fenced text, which reads as one,
`{{ … }}` is literal text today: `"count {{ n }}"` is the Text `count {{ n }}`. The note leaves
"`{{ }}` beyond element content: attribute strings, string literals, and the `&Text` slot rule"
open.

Want: `""` literals and `=` fenced text take `{{ expr }}` as element content does, one rule for
both; a `-` fence stays raw.

Decide first:
- What a text literal with a live hole is: a live `&Text` (a closure, re-run when what it reads
  changes), as a hole is in element content; and where it may go (an element's content or
  attribute, a `&Text` slot, a cell) and what it is anywhere else (an error, or a snapshot).
- Escapes: `\{{` for a literal `{{`, as in element content; an unclosed `{{` an error.
- How it meets `#{ }`, the snapshot splice, in the same literal.

A `{{` in a fenced comment is comment text either way (tested in core_types/fenced_text).

## Blocked

Waits on `for-reactive-text-interpolation-beyond-element-content`, whose Blocked section asks
whether the two are one ticket (leaning: yes, this one closed into it) and settles the same
decisions: what a literal with a live hole is (a live `&Text`; refused in a `Text` slot), where it
goes, `\{{` for a literal `{{` and an unclosed `{{` an error, and how it meets `#{ }` (both in one
literal, snapshot parts once). A `-` fence stays raw; a `=` fence reads as a `""` literal.

Done: nothing; no worktree.
