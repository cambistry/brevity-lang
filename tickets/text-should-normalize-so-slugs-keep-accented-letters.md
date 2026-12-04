---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/957304f3270c72c169c3808cbe4f8d0d501b7cd5
---
# Text should normalize, so a slug keeps an accented letter's base

Found in `the-board-makes-deletes-and-copies-a-ticket`. `kanban/board.mjs`'s `slugify` folds an
accented letter to its base (NFKD, then the combining marks dropped): "Café menu" is
`cafe-menu`. Brevity's Text has no normalization, so `kanban/bv/tickets.bv`'s `slugify` makes
it `caf-menu`.

Want: a Text function for Unicode normalization (`Text.normalize(t, "NFKD")`, or a narrower
`Text.fold`), on every target, and the bv board's slugify using it.

## Decision (2026-12-02, the user)

No library function. The bv board spells a slug's letters in ASCII itself, in
`kanban/bv/model/tickets.bv`: a table of Latin-1 and Latin Extended-A lower-case letters (so `ø`
and `ß` too, which NFKD leaves), and accents typed apart (U+0300 to U+036F) dropped. Real
normalization, and how it meets Text and GraphemeText, is
`normalization-and-the-text-types`. (A `Text.fold` was built first and dropped: the name means
reduce elsewhere, and no standard library has it.)
