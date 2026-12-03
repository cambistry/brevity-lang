---
created: 2026-12-03
---
# bv board crashes on an empty ticket or column

The bv board crashed three times on 2026-12-03 (`kanban/bv/.scratch/faults.log`).

## Faults
1. **08:25:01 and 08:25:06, `model/tickets.bv`.** `@newest`'s sort by slug (`~_lambda_1`) gets an empty entry (`"op":[[null],"~_lambda_1"]`): "Cannot read properties of undefined (reading 'slug')". Called by `model/board.bv` `~arrange!` > `newest`, and the error goes up to a crash. The second came 3 seconds after a restart (message id `.936`).
2. **08:10:30, `__main__.bv`.** `~allAt(13)` reads `cards` from a `null` column: "Cannot read properties of null (reading 'cards')". The chain is `~keep!` > `~refresh!` > `@4` > `~selectedIn(13)` > `~cardsAt` > `~allAt`. The board asked for column 13 before its list of columns had that many.

## Leading suspect (not confirmed)
In the js target an actor doesn't finish one message before starting the next: `receive` calls `#dispatch` without awaiting it, so two handlers run interleaved wherever one awaits. Every list lambda waits once per element (`sortByAsync`, the `selfSend`s), so a handler can be paused in the middle of a single line.
- `tickets.bv` `relist!` reads `all` twice: `heldSlugs` from `List.map(all)`, then `held = all`. If a ticket deletion (`sub tickets` with `d == null`) runs between the two reads, `held` is shorter than `heldSlugs`. `List.at(held, i)` then runs past its end and gives `undefined`, which goes into `all` and later into `newest`'s sort.
- `relist!` and `sub tickets` both set `all` from copies they took earlier, with waits in between, so whichever finishes last overwrites the other's change.
- Fault 2 may be the same pattern in `__main__.bv`: the board shrinks while a refresh still holds an old column index.

Timing: `ff272389` (07:38) made Tickets update one ticket at a time, and `27272107` (07:59) changed when the board rearranges. At 08:25, `.kanban` had git activity (a ticket commit, the board's sync) while the board was rebuilding its list. Not ruled out: the compiler commits `8fd91266` (08:12, untyped binds take a known reply type) and `d2ad321f` (08:25). The board was rebuilt with them at 08:24.

Did not reproduce with `node kanban/profile-bv.mjs --keys 2`. Its copy of `.kanban` has no git, so nothing changes files while it runs.

## Next
1. Write a failing test first: a ticket file deleted (or added) while the listing is being rebuilt, and the board's columns shrinking during a refresh.
2. Decide which layer to fix:
   - Make these handlers safe against interleaving: read `all` once, and apply changes to the current value rather than to a copy.
   - Or make an actor finish one message before the next starts. That is a language and runtime question, so check `notes/` for what the actor model promises before choosing it.
3. If the cause turns out to be the compiler commits instead, bisect `8fd91266` and `d2ad321f`.
