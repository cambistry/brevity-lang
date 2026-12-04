---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/b7ddd19fab0d7ff18329fcf1bbbeedf1799356a6
---
# Fix: opre's File sends a file's text unescaped, so a program loses its backslashes

Found in `the-board-prints-itself`. A Text goes on the wire escaped (`\` as `\\`, `#<` as `\#<`)
and a program unescapes what arrives (notes/opre-text-and-addresses-2026-11-27.md). opre's File
(`opre/file.mjs`, and Dir's entries through it) sends a file's text as it is on disk, so a
program halves its backslashes: a ticket titled ``Comments should be `\`, `\\ … \\` and fences``
prints, through the bv board's `--print`, as ``… `\`, `\ … \` …``.

The other way likely too: a program's text arrives at File escaped, so a write would double each
backslash on disk (`Tickets.create!` with a title holding one).

Done when: File and Dir escape the Text they send and unescape the Text they're sent, a test
round-trips a file holding `\`, `\\` and `#<` through a program unchanged, and the opre and board
tests are green.
