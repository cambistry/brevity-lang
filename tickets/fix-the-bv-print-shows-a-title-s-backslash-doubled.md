---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/98e75d952e5e3dc6ba9fc2305dc31b9008a2054c
---
# Fix: the bv board's print shows a title's `\` doubled

`opre run kanban/bv --print` over the real .kanban writes the title
"Comments should be `\`, `\\ … \\` and fences only" as "…`\\`, `\\\\ … \\\\`…" on main, and
"Opre: escape a literal #< in message strings" as "…\#<…": the wire's escapes (`\` as `\\`,
`#<` as `\#<`, notes/opre-text-and-addresses-2026-11-27.md) reach the text a second time
somewhere between the tickets model and `Process.write`. board.mjs prints both as written.

After `fix-bv-board-s-ticket-data-differs-from-board-mjs` (the title read by a regex) the `#<`
title prints right and the lone `\` is still doubled ("`\\`, `\\ … \\`"). Find where a Text is
escaped and not unescaped; check the view's title line too.
