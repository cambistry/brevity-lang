---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/2fed89f0acb6210f6269c7fdfa32afe278d0e1c9
---
# Fix: a claim's handle is numbered only for a different claimant

Today: a second ticket picked up on the same machine shows its handle numbered, `[mini(1)]`. The
board keys a claimant by station and agent flag (`claimant`, `kanban/board.mjs`: `station` plus
`\0agent`), so one machine's claim from its board (`agent: no`) and its claim from an agent session
(`agent: yes`) count as two claimants whose handles read alike, and the second is numbered. The
comment on `claimTag` and `claims.test.js` ("one station as the user and as an agent reads as two")
make that the rule.

Want: the `(n)` suffix appears only when a different workstation or session works out the same
handle. Every claim from one machine, board or agent, shows its plain handle.

Decide: what "session" means here. Claims record no session today, only `station` and `agent`.
Either two agent sessions on one machine are one claimant (key by station alone), or a claim
records its session and two sessions on one machine are told apart. The split pane's "(agent)"
already says which kind of claim it is.

Test (`npm run test:board`): two claims from one station, one as the user and one as an agent,
both show the plain handle; two stations whose handles read alike are still numbered.

## Decision (2026-12-01, the user)

One claimant per machine: claims are keyed by station alone, so the board's claim and any agent session's on one machine show the plain handle; only stations whose handles read alike are numbered.
