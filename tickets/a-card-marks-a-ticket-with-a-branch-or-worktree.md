---
created: 2026-12-22
assigned: Chriss-Mac-mini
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

The user, 2026-12-22:

- **The glyph:** `⎇` (U+2387).
- **Where:** last on the card, in the two-line list view, after its `[…]` info.
- **Its colour:** green for a worktree here; yellow for a branch only on origin.
  Neither, nothing.
- **A worktree is kept here only while its ticket is in WIP** (the process rule behind it, in
  `.claude/commands/work.md`): a green glyph outside WIP is a tree to remove.
