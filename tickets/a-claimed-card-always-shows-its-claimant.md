---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/7f2b3bfa71ed65c7e22b8319a4f128b12393c571
---
# A claimed card should always show its claimant, however long its title

Problem: a card whose title wraps past two lines loses its claim tag. `cardsOf`
(`kanban/board.mjs`) appends the tag to the title (`${title} [handle]`, plus the age when
stale), and `cardLines` wraps that and keeps two lines, the second cut with `…`. On a long
title the cut takes the tag, so the card shows no claimant. The colouring in the board's render
then finds no ` [handle]` on the last line and leaves it plain (its comment: "cut off by the
width, it shows plain").

Want: the tag is never cut. The title is cut to make room: the card's last line ends with
` [handle]` (and the age, when stale), and the title before it ends with `…` where it doesn't
fit. On a column too narrow for even the tag, the tag wins over the title.

- The `*` mark on this station's cards is unchanged.
- `--print` already puts the handle after the slug, uncut: unchanged.

Test (`npm run test:board`): a claimed ticket whose title wraps past two lines at the column
width shows ` [handle]` at the end of its last line, coloured; and a claimed ticket with a short
title is unchanged.
