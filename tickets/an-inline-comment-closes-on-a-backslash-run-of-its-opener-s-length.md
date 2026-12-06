---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-inline-comment-closes-on-a-backslash-run-of-its-opener-s-length
---
# An inline comment closes on a backslash run of its opener's length

An inline comment (`\\ … \\`, `notes/comments-and-fenced-text-2026-12-02.md`) closes at the
first `\\` after it opens (`src/lexer.js`), so it can't hold a `\\`: commenting out part of an
expression whose string has one (`"C:\\dir"`) isn't possible mid-line.

Proposal (discussed 2026-12-05, not decided): a run of N backslashes (N ≥ 2) opens an inline
comment, which closes only on a run of exactly N, as a `-` fence closes on exactly its opener's
length (and Markdown's backtick spans).

```brevity
x = 1 \\ plain aside \\
x = 1 \\\ see C:\\temp \\\
y = f(a \\\\ , "a\\\b" \\\\ , b)
```

- No valid program changes meaning: a run of three or more is an error or mis-lexes today.
- Content can't end with a backslash flush against the closer (the run would be too long): a
  space separates them.
- Still closes on the line it opens on; unclosed is a compile error.
- On landing, the note gets a dated successor (or update) with the rule.
