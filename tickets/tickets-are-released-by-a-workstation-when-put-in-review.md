---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/tickets-are-released-by-a-workstation-when-put-in-review
---
# Tickets are released by a workstation when put in Review

Seen: `sub-replies-at-once-and-sub-dot-waits-for-the-first-change` reached Review by an `order`
move (1b403f89, Active → Review) with mini's claim still on it; `reactive-holes-in-text-literals`
went to Won't Do claimed. Only `review.mjs` released a claim.

## Done (2026-12-06)

A claim holds only while its ticket is in Active or Blocked. `claim.mjs` treats a claim on a
ticket anywhere else as void (it refuses no claim and doesn't stop `next`), and each claim
releases the void ones in its commit (`claim: <slug>; release <void>…`). The bv board keeps a
claim on a move into Blocked (it released it) and releases it on a move to any other column (it
released only on a move out of Active). Moves made by hand are covered by the next claim's
sweep. `kanban/board.mjs`, the fallback, is unchanged.
