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

## Decision (2026-12-02, the user)

`Text.fold(t)`: NFKD, then combining marks dropped, on every target. Rust uses the
`unicode-normalization` crate; js `String.prototype.normalize`; erlang
`unicode:characters_to_nfkd_binary`. The bv board's slugify folds before it lowers.
