---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/b34844fa9cf4860f55d2f38d42ed167a2aa563cc
---
# A rejected ticket says why, on the board and in land.mjs

Builds what `design-comments-on-a-rejected-ticket` decided; the design is
`notes/rejection-comments-2026-12-02.md`.

Want:
- `kanban/board.mjs`: moving a card from Review to Blocked asks `Rejected because:` on the
  status line; Enter appends `## Rejected <date>` and the text to the ticket, Esc skips it.
  The move stands either way, and the ticket's edit commits and pushes with it.
- `--print` marks a ticket with an open `## Rejected` section (`!rejected`).
- `kanban/land.mjs`: landing a slug answers its own open section; `--answers <slug>` answers that
  ticket's and moves its line back to Review with the fix's. Answering is the line
  `Answered by <commit> (<slug>).` under the section.
- `memory/ticket_worktrees.md` (Rejected): read the open `## Rejected` section before the fix,
  and land a follow-up fix with `--answers`.

Done when: tests cover the prompt (saved and skipped), the mark, and both ways of answering;
`npm run test:board` is green.
