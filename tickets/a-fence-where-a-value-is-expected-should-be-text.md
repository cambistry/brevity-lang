---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/41332ac15f6c9ba6b8dc382dbc72a98ad45cb01a
---
# A fence where a value is expected should be a text literal

Design: `notes/comments-and-fenced-text-2026-12-02.md`, "Fenced text" and "Text or comment".
After `comments-should-be-backslash-and-fences-only`, which settles the fence and its closing
rules.

Today: a fence opens a block comment, and only at the start of a line. Multi-line text is a
double-quoted string.

Want:

    raw = ---
      \ and #{this} are literal
      ---

    live = ===
      Hello #{name}.\n
      ==========

    also =
      ---
      the fence may sit on its own line when the line before owes a value
      ---

- A `-` fence is raw text: `\` and `#{` are literal. It closes on a `-` fence of exactly the
  opener's length.
- An `=` fence takes the double-quoted string's escapes and `#{}`, and `\` before a line break
  joins the lines. It closes on any `=` fence.
- The text starts on the line after the opener; text on the opener's line is a compile error.
- The closing fence is alone on its line. Its column is the baseline: that much indentation is
  removed from each line, and a line indented less is a compile error.
- The final line break is not part of the text.
- The end of the file inside fenced text is a compile error.
- A fence that does not start its line is text (`doc = ---`, `f(---`).
- A fence that starts a line is text when the line before ends in an operator that owes a value
  (`takeOp`, `src/parser.js:520`), and a comment everywhere else, brackets included.
- `===` is a fence and never an operator.

All targets: the literal is an ordinary Text value, so the work is in the lexer and parser.

Done when: tests cover both kinds, de-indenting, the closing rules, text against comment at a
line start, and each compile error; the language docs show the form; the full suite is green.

## Decision (2026-12-02)

`=` and the lineal form conflict: `x =` then a line break opened a lineal body, so the `also =`
example was a body, not a value. For now:
- `x =` at the end of a line expects a value on the next line, as a line ending in an operator
  does. A fence that starts that next line is text.
- `x` then `=` on its own line opens the lineal form.

Lineal parsing and the tests move to that here. Follow-up: `x-then-newline-equals-should-expect-a-value`.
