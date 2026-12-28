# Comments and fenced text — 2026-12-02

Decided in discussion (the user); not implemented. Supersedes the comment forms in
`session-2026-03-04.md` and `session-2026-03-05.md`: `//` line comments, `--` comments and
labels, and the stitch (bare `--` or `//`).

## Comments

```brevity
\ a line comment
PARAMS = a, b   \ to the end of the line

fn = (a) { a * zed \\ inline \\ }

---
A block comment.
---

===
A louder block comment.
===
```

- `\` followed by a space or the end of the line comments out the rest of the line.
- `\\ … \\` is an inline comment. It closes on the line it opens on; an unclosed one is a
  compile error.
- (2026-12-05) An inline comment opens on a run of two or more `\` and closes only on a run of
  exactly as many, as a `-` fence closes on exactly its opener's length: `\\\ "C:\\dir" \\\` holds
  the `\\`. A run of another length inside is part of the comment. Its text can't end in `\`
  flush against the closer (the run would be longer); a space separates them.
- `\` followed by anything else is a compile error. Every `\x` pair is reserved.
- A fence is a line of nothing but `-` or nothing but `=`, three or more. A fence that
  starts a line opens a block comment. A `-` comment closes on a `-` fence of exactly its
  opener's length; an `=` comment on any `=` fence. The same rule as fenced text, below.
- These are the only comments. `//` and `--` are not comment forms, and there is no `/* */`.
- There is no stitch. A line holding only `\` is not a blank line; it stands in wherever a stitch
  held one open.

A multi-line comment cannot start mid-line. Every line is wholly code or wholly comment, apart
from `\` tails and `\\ … \\`.

Style: three is the minimum, not the house length. A block comment's fences run 60 to 76
characters, one length throughout a file (`kanban/bv` uses 72), and its text wraps within them,
never splitting a code span. A blank line goes above the opening fence, so it reads as
describing what follows.

## Fenced text

A fence where a value is expected is a text literal.

```brevity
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
```

| | `-` fence | `=` fence |
|---|---|---|
| Content | raw: `\` and `#{` are literal | the double-quoted string's escapes and `#{}`; `\` before a line break joins the lines |
| Closes on | a `-` fence of exactly the opener's length | any `=` fence |

Both kinds:
- The text starts on the line after the opener. Text on the opener's line is a compile error.
- The closing fence is alone on its line. Its column is the baseline: that much indentation is
  removed from each line, and a line indented less is a compile error.
- The final line break is not part of the text. A blank line before the closing fence gives one
  (or `\n`, in an `=` fence).
- Reaching the end of the file inside a fence, text or comment, is a compile error.

### Text or comment

Amended by `a-fence-is-text-only-where-a-value-is-asked-for-2026-12-27.md`: a fence straight
after `{` is a comment, and one directly in `[ ]` or `( )` is text.

- A fence that does not start its line is text: `doc = ---`, `f(---`.
- A fence that starts a line is text when the line before ends in an operator that owes a value
  (the lines the parser already continues: `a +` then `b`), or in an `=`. Everywhere else it is
  a comment.

### `=` owes a value

`x =` at the end of a line owes a value on the next line, as a line ending in an operator does:
`also =` then a fence is text. An `=` alone on its line joins the line before it, so `x` then
`=` is `x =`, and owes a value on the next line too:

```brevity
str
=
=========
interpolated #{text}
=========
```

A blank line between the name and the `=` breaks the join, and the `=` is a parse error.
(`x =` then a line break, and `x` / `=`, once opened lineal bodies; a lineal body opens with
`-->`, notes/lineal-bodies-2026-12-02.md.)
- Inside brackets a line break separates items and owes nothing, so a fence that starts a line
  there is a comment. A text argument opens on the bracket's line.

## Why

- **`\` for comments.** One light character, and one line-comment form in place of two. `//` and
  `--` each meant a comment with content and a divider when bare. Forth is the precedent,
  including the space after it.
- **`\\` on one line only.** `\\` is the commonest string escape, so a multi-line `\\` region
  around commented-out code would end at the first `"C:\\dir"`. A same-glyph toggle also cannot
  nest, and a stray one would comment out the rest of the file. Fences cover long comments.
- **Raw `-`, live `=`.** The quiet fence is inert, the loud one is live. The same split as
  shell's `<<'EOF'` and `<<EOF`.
- **Exact length for `-` only.** Raw text has no escape, so a fence of another length is its way
  to hold a dash line; the text is finite, so some length is always free. An `=` fence can write
  `#{"====="}`, so a lazy close costs it nothing. Comments follow the same rule, so each glyph
  has one, and a `-` comment can hold commented-out code that contains raw text.
- **No look-ahead heredoc** (`Svc.send(DOC>>)`, body after the statement, named terminator).
  `>>` is a binary operator, the body makes the statement non-contiguous, and an exact-length
  fence already holds any text. Later work, if a need shows.
- **Three for both.** One minimum to remember. `===` is then a fence and never an operator; an
  identity comparison spelled that way is not wanted.
- **Final line break trimmed in both.** Tying it to the fence kind would give the kinds a second,
  unrelated difference.
- **Reserved `\x`.** A glyph added later (a line continuation, say) can begin with `\` without
  changing what any comment means. `\` then a line break is not available for that: it is the
  empty comment, so deleting a comment's text would join two lines.

## Open questions

- **What the divider ended.** Settled: no source used it to separate statements or end
  open-style params. Its one other use was ending a lineal reply (`return` then `:a` on its own
  lines) so that the next function could follow directly. A lineal reply ends at a blank line
  or the end of the file.
- **A non-string line continuation.** Not needed today: a trailing operator and brackets
  continue a line. A reserved `\x` pair is there if one is. Ticket
  `investigate-a-line-continuation-glyph`.
