---
created: 2026-12-30
after: fix-a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs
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

## Waits on

`fix-a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs` (Accepted, not landed). It lowers `Text.contains(t, if (c) "a" else /b+/)` into an `if` of the two calls. Without it, this ticket's example, lexed as a regex, fails to build on rust (`regex::Regex: IntoValue`), so its runtime test can't pass.

The lexer change is done, as `WIP:` on `t/fix-a-regex-just-after-an-if-s-condition-is-read-as-a-division` (src/lexer.js): a `/` just after the `)` closing an `if`'s condition begins a regex, and a `/` after any other `)` still divides. The front end takes the example. Still to do after the landing: rebase, the runtime test on every target (the example, `(a) / b` and `if (c) (a) / 2 else 0` still dividing), and the suite.
