---
created: 2026-12-01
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
