---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-landing-or-refresh-claim-is-verified-on-origin
---
# A landing or refresh claim is verified on origin before the work starts

The user, 2026-12-06: a station starting a landing or a refresh first claims the ticket on the
board, and verifies it holds the claim on the `.kanban` repository, before it rebases or tests.
To land, it must be the only live (not expired) landing claim. Landing and refresh claims both
show on the visible board (they do: `[pro3]` on the Accepted card while landing).

`take()` (kanban/claim.mjs) trusts a push that succeeded. Want: after the push, fetch
`origin/kanban` and read it back: `claims/<slug>` this station's with its `work`, and, to land,
no other station's live landing claim on an Accepted ticket there. Not so (a board app wrote its
older lists or claims over it, or another station won): try again from a pull, or give way
(`{ ok: false }`). Tests: a claim overwritten on origin right after the push is noticed.
