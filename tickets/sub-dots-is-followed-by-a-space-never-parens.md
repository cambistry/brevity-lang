---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/sub-dots-is-followed-by-a-space-never-parens
---
# Fix: `sub...` is followed by a space, never parens

The fix for `sub-sub-both-supported`, rejected 2026-12-06 after it landed (`4550165e`). The user:
"`sub...(c.val, (v) -> { @last <- v })` Yeah, I don't like it. Whitespace required after the
sub... form", and "that form should not work with parentheses grouping the expression and the
handler. In that case, use the trailing form."

```brevity
sub... c.val, (v) -> { @last <- v }        \ ok
sub... c.val (v) -> { @last <- v }         \ ok: a trailing block
sub... (c.val), (v) -> { @last <- v }      \ ok: parens around the subject alone
sub(c.val, (v) -> { @last <- v })...       \ ok: the trailing form
sub(c.val) (v) -> { @last <- v }...        \ ok
sub...(c.val, (v) -> { @last <- v })       \ error: no space after sub...
sub...(c.val) (v) -> { @last <- v }        \ error: no space after sub...
sub... (c.val, (v) -> { @last <- v })      \ error: parens around the subject and the function
```

Tests in `__tests__/keywords/subscribe_quiet.test.js`; `notes/sub-quiet-2026-12-05.md` follows.
Readied with `review.mjs <this> --answers sub-sub-both-supported`.
