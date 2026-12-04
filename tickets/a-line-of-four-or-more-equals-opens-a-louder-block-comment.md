---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/0014e64888edf38995573e111b3ddcc112bb37aa
---
# A line of four or more `=` opens a louder block comment

The user (2026-12-01): a louder comment block, written as the dashed one is.

Today a line holding only three or more dashes (and trailing spaces) opens a block comment, and
the next such line closes it (`src/lexer.js`, block comment mode; `__tests__/syntax/comments.test.js`):

```brevity
---
A block comment.
---
```

Want the same with `=`, four or more, for a block that stands out:

```brevity
====
A louder block comment: a section's heading, a warning.
====
```

- A line holding only four or more `=` (trailing spaces allowed) opens it; the next such line
  closes it. Four, so the line can't be read as `==`, `===` or any operator.
- Each kind closes only itself: a `---` line inside a `====` block is comment text, and a `====`
  line inside a `---` block is too, so a dashed block can sit inside a louder one.
- Like the dashed block, the opening line must be the line's first non-whitespace.
- A test beside the dashed block's in `comments.test.js`, on every target.

Open: whether a `====` line that never closes is an error at the end of the file, as the dashed
block's is or isn't today (match it).
