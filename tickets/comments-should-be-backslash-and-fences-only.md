---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/8eaf25ec0054143e5f40746c4f3594ace937ef48
---
# Comments should be `\`, `\\ … \\` and fences only

Design: `notes/comments-and-fenced-text-2026-12-02.md`, "Comments".

Today:
- `// text` and a line-start `-- text` are line comments.
- Bare `//` and bare `--` are the DIVIDER token (the stitch). The parser takes it as a statement
  separator and as the end of open-style params.
- A line of three or more `-`, or four or more `=`, opens a block comment; any fence of its kind
  closes it (`src/lexer.js:182`–`292`).
- `\` has no meaning in code.
- The end of the file inside a block comment is accepted.

Want:
- `\` followed by a space or the end of the line comments out the rest of the line.
- `\\ … \\` is an inline comment, closed on its own line; unclosed is a compile error.
- `\` followed by anything else is a compile error.
- A fence is a line of nothing but `-` or nothing but `=`, three or more. One that starts a line
  opens a block comment. A `-` comment closes on a `-` fence of exactly its opener's length; an
  `=` comment on any `=` fence.
- The end of the file inside a block comment is a compile error.
- `//`, `--` and the DIVIDER token are gone. Each fails as an ordinary parse error, with no
  diagnostic of its own; a test keeps that each errors.
- A line holding only `\` is not blank: it does not end a lineal body.

Find:
- What relies on the DIVIDER as a separator or as the end of open-style params, and what that
  source writes without it (the note's open question). A design question for the user if a
  `\`-only line or braces don't cover it.

Tasks:
- Every Brevity source in the repo moves to the new comments: `__tests__/`, `kanban/bv/`,
  `LANGUAGE_OVERVIEW.md`, `LANGUAGE_FEATURES.md`, examples.
- Brevity in a JS template literal loses a `\` before the lexer sees it. A test source that
  carries a comment uses `String.raw`.

Done when: no source uses `//` or `--` as a comment or a stitch, and the full suite is green.

`a-fence-where-a-value-is-expected-should-be-text` builds on the fence rules here.
