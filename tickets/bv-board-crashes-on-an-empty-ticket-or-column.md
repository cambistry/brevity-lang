---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/6571b3844d51657f5955baea01775ad08e753a67
---
# bv board crashes on an empty ticket or column

The bv board crashed three times on 2026-12-03 (`kanban/bv/.scratch/faults.log`).

## Faults
1. **08:25:01 and 08:25:06, `model/tickets.bv`.** `@newest`'s sort by slug (`~_lambda_1`) gets an empty entry (`"op":[[null],"~_lambda_1"]`): "Cannot read properties of undefined (reading 'slug')". Called by `model/board.bv` `~arrange!` > `newest`, and the error goes up to a crash. The second came 3 seconds after a restart (message id `.936`).
2. **08:10:30, `__main__.bv`.** `~allAt(13)` reads `cards` from a `null` column: "Cannot read properties of null (reading 'cards')". The chain is `~keep!` > `~refresh!` > `@4` > `~selectedIn(13)` > `~cardsAt` > `~allAt`. The board asked for column 13 before its list of columns had that many.

## Cause (found with `opre run --trace`, 2026-12-03)
A compiler gap, not a race. A cell write reads an own function's reply into the cell's type (`as_check.js` `markCellCalls`) only when the call is the whole value, and only in functions' bodies. In `tickets.bv`'s `sub tickets`, `all <- if d == null { … } else { changed(…) }` got neither: the call is inside an `if`, and a `sub` handler is in the actor's own body.
- `changed`'s reply is a List of Tickets in wire form (an array of `[{slug…}]`) when it appends a new ticket; mapping happens to give a real List.
- So after a ticket file is added, `all` is briefly a JS array. `_List.toArray` reads that as `[undefined]`, the empty entry `newest`'s sort trips on. The next `relist!` rebuilds `all`, which hid it, except when the board's `newest` ran in between (`n`, or a ticket file arriving at startup).
- The trace of the crash: `make!` writes the file, Dir sends the listing and the file's change 1 ms apart, the board arranges, `newest` faults.

## Fix
`markCellCalls` also reads a typed cell's value into its type when it's an `if` or `catch` holding an own call, and it visits the actor's own body and constructor too. Tests: `__tests__/functions/own_call_reply.test.js` (the plain-Brevity form), `kanban/bv/__tests__/tickets.test.js` (a ticket made, then read at each change; files churned). Both fail without the fix.

`opre run --trace <log>` comes with it, for the next fault like this.

Fault 2 (08:10, `~allAt(13)` of a `null` column in `__main__.bv`) is unexplained. It came during a sync's `rebase --autostash` that the crash left half-done. Watch for it after this lands.
