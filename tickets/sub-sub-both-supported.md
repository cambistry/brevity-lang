---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/commit/4550165e042897be2235d9eb69483bee9b16bc76
---
# sub()... / sub... both supported

sub... is spelled differently depending on use of parentheses:

sub... c.val, (v) -> { @last <- v }

BUT

sub(c.val, (v) -> { @last <- v })...

## Rejected (2026-12-06, the user)

`sub...(c.val, fn)` goes: the user doesn't like it. `sub...` takes whitespace after it, and never
parens grouping the subject and the handler: with parens the ellipsis follows them,
`sub(c.val, fn)...`. So `sub...(…)` and `sub... (c.val, fn)` are errors (and `sub...(…)...`), the
tests and `notes/sub-quiet-2026-12-05.md` follow. Landed already (`4550165e`): the fix is its own
ticket, readied with `review.mjs <fix> --answers sub-sub-both-supported`.
