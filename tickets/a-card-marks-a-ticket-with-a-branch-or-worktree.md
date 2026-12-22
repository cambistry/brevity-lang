---
created: 2026-12-22
---
# A card marks a ticket with a branch or a worktree

The user, 2026-12-22: a subtle marker on a card in the board's list for a ticket with work kept
on it, a worktree here or a `t/<slug>` on origin: a small trailing branch glyph, in green.

## Want

- In the bv board's list (`kanban/bv`), a card whose ticket has a worktree (`.worktrees/<slug>`)
  or a `t/<slug>` branch, here or on origin, ends in a green branch glyph, after its tags. A
  ticket with neither shows nothing.
- The same in `npm run board -- --print` (`kanban/bv/view/print.bv`), plain.
- Read from what git already holds: `git worktree list`, the local `t/*` and the fetched
  `refs/remotes/origin/t/*` (the board's sync fetches); no network call per repaint.
- Tests beside the board's (`npm run test:board`), and the change copied to `~/code/kulakanban`.

## Decision

- **The glyph** (the user, 2026-12-22): `⎇` (U+2387), a horizontal branch, one column wide. If
  it renders poorly in a terminal: `⌥` (U+2325) or `⊶` (U+22B6).

## Open

- **One glyph or two:** whether a worktree here and a branch only on origin look different (e.g.
  the glyph green for a worktree here, dim for origin only).
