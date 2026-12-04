---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/db12f3098032cbe284827edf3dfc3011fb382fdc
---
# The board polls GitHub on its clock

The real board, under `kanban/bv/`: every 15 seconds (`Clock.every(seconds: 15)`) it fetches and
rebases `kanban` from GitHub through the git actor (`kanban/bv/git.mjs`), and pushes its own list
changes; the files it reads update through their watches, not the poll. `r` does the same at once.
Design reference: `kanban/speculative/board.bv` (`@sync`).

Structure (2026-12-01, the user): a substantial class goes in a file of its own under
`kanban/bv/`, reached with `use`, so it runs as its own actor and the board's parts talk across
actors. Less efficient, but the board dogfoods the language, and cross-actor messaging is its heart.
