---
created: 2026-12-30
branch: t/fix-a-regex-just-after-an-if-s-condition-is-read-as-a-division
---
# Fix: a regex just after an `if`'s condition is read as a division

Met on `fix-a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs`.

Problem: on `main` (748ed2e87),

```brevity
@a = (c Boolean) -> Text.contains("x", if (c) /b+/ else "a")
```

fails to compile: "Unexpected token in expression: SLASH '/' (line 1)". The lexer reads a `/` after
`)` as division, and an `if`'s condition ends in `)`. `if (c) "a" else /b+/` compiles.

Expect: a regex right after an `if`'s condition is a regex, so the example compiles and replies
`false` for `c` true. A `/` after any other `)` (`(a) / b`) stays a division.
