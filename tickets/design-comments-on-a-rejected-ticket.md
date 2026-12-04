---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/19c88f06968c7aa352efe45fbb47f4ff1565490c
---
# Design: attach comments to a rejected ticket

Rejecting a ticket from Review moves its line to Blocked / Rejected and nothing else: the
reason isn't recorded anywhere the working station can read it. On 2026-12-01 a landed ticket
showed up in Blocked with no word on why; the agent couldn't tell a rejection from a board
writing older lists back, and had to ask.

Decide:
- Where a comment lives: in the ticket (a `## Rejected` section, dated, one per rejection), or
  beside it (`comments/<slug>`, like `claims/`), so the ticket's text stays the spec.
- How it's written: the board asks for one when a card moves from Review to Blocked (an editor,
  as `e` opens, or a one-line prompt), may it be skipped, and can a comment be added to any
  ticket at any time, not only on rejection.
- How it's read: the split pane and the ticket view show it; `--print` marks a ticket that has
  one; the station picking the ticket up reads it before the fix.
- What happens to it when the fix lands and the ticket moves back to Review: kept as history,
  or marked answered.

## Decision (2026-12-02, the user)

All four as recommended; the design is `notes/rejection-comments-2026-12-02.md`.
- In the ticket: a dated `## Rejected <date>` section per rejection.
- Written by a one-line prompt when a card moves Review → Blocked; Esc skips. A longer one, or
  a note on any ticket, is `e`.
- Read as part of the body; `--print` marks an unanswered rejection.
- When the fix lands: kept, marked answered (`Answered by <commit> (<slug>).`).

Default taken here (not asked): a follow-up fix names its ticket with `land.mjs --answers <slug>`;
a reopened ticket answers its own section. Built by `rejection-comments-on-the-board`.
