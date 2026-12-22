---
created: 2026-12-22
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-card-marks-a-ticket-with-a-branch-or-worktree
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

## Done

- `kanban/bv/model/sync.bv`: `@trees` (a worktree here, by its branch `t/<slug>`) and `@branched`
  (a `t/<slug>` here or at origin as last fetched), read by `kept!` after each sync and poll's
  fetch, before `current`, so a `✓` never paints without its `⎇`; `@worktrees!` and `@branches!`
  read them on demand. All from what git holds: no network call beyond the fetch already made.
- `kanban/bv/__main__.bv`: the tail ends in ` ⎇` (after the `[…]` tag and a stale claim's age),
  coloured by `keptStyled`: green (32) for a worktree here, yellow (33) for a branch alone; only
  its colour is reset, so bold, dim and the cursor's reverse run on. A change to either list
  forgets the memoised card heights.
- `kanban/bv/view/print.bv`: `--print` ends such a line in a plain ` ⎇`. `--watch` runs no git,
  so it shows none (said where watch is documented).
- A local `t/<slug>` with no worktree counts as a branch: yellow.
- Tests: `sync.test.js`, green for a worktree, yellow after it goes, nothing after the branch
  goes, and the checked case's Beta (its branch on origin) with its `⎇`; `print.test.js`, a
  branch and a worktree in its fixture, on js, erlang and rust. `npm run test:board`: 323 passed,
  twice.
- `~/code/kulakanban` isn't on this station: the copy there is still to make.

### Probed

| Shape | main | branch |
|---|---|---|
| `--print`, a branch alone, a worktree (js, erlang, rust) | no glyph | ` ⎇` (print.test.js) |
| Terminal card, worktree here (js) | no glyph | green `⎇` (sync.test.js) |
| Terminal card, branch on origin only, under the cursor (js) | no glyph | yellow `⎇`, reverse kept after it |
| Terminal card, claimed with tag | — | `⎇` after `[mini]` (real board, by `--print`) |
| Real board `--print` (js) | — | every `t/*` card marked, others not |
| `--watch` | — | no glyph, no git (by reading: not run) |
| Terminal on erlang, rust | not probed | not probed (built by print.test.js) |
