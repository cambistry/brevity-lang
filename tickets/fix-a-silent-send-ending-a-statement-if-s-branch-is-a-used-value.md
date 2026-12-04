---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/78c62aaff1ad2883867347aff3b66a1e19138c86
---
# Fix: a send ending a statement `if`'s branch is read as a used value

Found in `the-board-grabs-drops-and-moves-a-card`, in `kanban/bv/__main__.bv`'s `drop!`:

    if to != "(unfiled)" { Board.place!(card, to, at)... }

fails: "Cannot use the result of 'Board.place!()' — it is declared as silent (return .)". The
`if` is a statement (lines follow it), so its branch's last line is no value. `Board.place!`
returns self (`re: [":*"]` in board.bv's document), yet the view's document for it reads as
silent. Worked around through a private writer, `place!`.

Related: `fix-a-statement-if-s-branch-values-are-not-warned` (the same question, for warnings).

Done when: a send ending a statement `if`'s branch compiles, a `self`-returning remote call
isn't read as silent, tests cover both, and the full suite is green.
