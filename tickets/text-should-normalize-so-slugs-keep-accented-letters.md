---
created: 2026-12-02
---
# Text should normalize, so a slug keeps an accented letter's base

Found in `the-board-makes-deletes-and-copies-a-ticket`. `kanban/board.mjs`'s `slugify` folds an
accented letter to its base (NFKD, then the combining marks dropped): "Café menu" is
`cafe-menu`. Brevity's Text has no normalization, so `kanban/bv/tickets.bv`'s `slugify` makes
it `caf-menu`.

Want: a Text function for Unicode normalization (`Text.normalize(t, "NFKD")`, or a narrower
`Text.fold`), on every target, and the bv board's slugify using it.

## Blocked

Question for the user: which Text function, given what each target has?
- js: `String.prototype.normalize` (all four forms) and `/\p{M}/u`.
- erlang: `unicode:characters_to_nf{c,d,kc,kd}_binary`; marks via `re` with `ucp`.
- rust: nothing in std; needs the `unicode-normalization` crate (a new dependency in every
  `rust/w*` workspace, so one dependency rebuild each) or a hand table.

Options: (a) `Text.normalize(t, "NFKD")`, all four forms, and slugify drops marks with
`Text.replace(t, /\p{M}+/, "")` (needs `\p{M}` in Brevity regexes on every target: unchecked);
(b) `Text.fold(t)`, NFKD then marks dropped, one function, no regex class needed; (c) both.
Leaning (b) now, with the crate for rust: it's what slugify needs, and `normalize` can follow
when something wants a form. Nothing built yet.
