---
created: 2026-05-12
children: a-direct-call-keeps-what-a-message-means, the-lowered-tree-marks-each-direct-call, own-function-calls-are-direct, js-calls-a-lambda-directly, rust-calls-a-direct-call-directly, erlang-calls-a-direct-call-directly, direct-calls-are-on-by-default
assigned: Chriss-Mac-mini
branch: t/optimize-and-or-inline-local-self-call-messages
---
# Epic: an actor's calls of its own code should be direct, with every message's meaning kept

Today: every call inside an actor is a message to self (notes/every-call-is-a-message-2026-12-24.md, decisions 4 to 7): an own function, a lambda given to `over`/`List.map`/`filter`/`reduce`/`sort`, a closure. On js each goes through `#selfSend` and `#dispatch`, tagged and escaped, with a pending promise; on rust through `self_send` and `handle_op`. Decision 6 of that note calls the direct call "the local-call optimization (a later epic)": it may change how a call is delivered, never its reply.

What it costs:
- The bv board: 60,000 local calls and 20,000 destructures take ~320 ms on js and ~360 ms on rust, ~7 ms on erlang; ~70% of js's is the message machinery (`own-function-calls-are-direct`).
- The web board (site/board/): a return visit takes ~10 s; after a `*Map`'s `put!` (`fix-a-map-s-put-copies-the-whole-map`), its profile is mostly `#dispatch`, `_bv_lone_tag`/`_bv_tagged`, `#selfSend` and `_receive`.
- Turns: on js each self-call is an await, where another message may cut in with no wait in the source (notes/open-turns-in-practice-2026-12-05.md, "Where a turn opens"); erlang and rust wait only at their wire waits.

History: `js-calls-a-local-function-directly` built it inside js codegen and was rejected (2026-12-05): "this must be a compiler optimization pass, not core compilation, and must be provable the same as the rigorous approach." Undone by `undo-js-direct-local-calls-until-they-are-a-pass`.

Expect, as the user framed it (2026-12-31):
- **Wire meaning is kept whole.** A call to self already never goes on the wire (a local id, `.N`); a direct call keeps what a self-message gives its callee and its caller: the reply and its `ty`, the calling scope a callee reads as `(:fr)`, a closure's captures, a silent call not waited on, a fault reaching the caller's `catch` as an error reply does.
- **A step of the front end,** after every call's requirements are settled: public functions, protected ones, those inherited from an EXTERNAL class (known only by its document) and overrides. A call goes direct only where its target is fixed there; the rest stay messages. It marks the call in the lowered tree and codegen reads the mark (notes/codegen-decides-nothing-2026-12-22.md).
- **Nothing removed:** each function keeps its arm, so a message from outside or through a function value still reaches it, and documents and wire tables don't change.
- **Provably the same:** behind a switch, as `BREVITY_FLATTEN` is (index.js `flattens`), the suite run both ways with the run without it the reference, until it's on by default.

The steps are its children, in order. Each target's step can land on its own once the mark does.

## Profiles

`node kanban/profile-bv.mjs --target <t> --keys 40 .kanban`, run from the branch's worktree, on this machine (8 cores, idle). Startup is until quiet; a key's row is its median to paint, with its cpu, bytes and messages. CPU in `#dispatch` and `#selfSend` is js's share of the time spent under keys.

| Point | Target | Switch | Build | First paint | Start (ms / messages) | Cursor key (ms / cpu / bytes / msgs) | Drop (ms / cpu / msgs) | `#dispatch` + `#selfSend` |
|---|---|---|---|---|---|---|---|---|
| baseline (2027-01-01) | js | off | 2774 | 5967 | 6271 / 32907 | 37 / 39 / 11036 / 8 | 350 / 590 / 159 | 18.6% + 14.4% of 2240 ms |
| baseline (2027-01-01) | erlang | off | 2788 | 1304 | 2813 / 3909 | waits on `fix-an-empty-text-pattern-fails-on-erlang` | | |
| baseline, the board fixed (2027-01-01) | erlang | off | 13552 | 1264 | 3109 / 4352 | 11 / 2 / 11048 / 8 | 239 / 35 / 171 | |
| baseline (2027-01-01) | rust | off | 3073 | 1245 | 2150 / 5328 | waits on `fix-the-rust-board-faults-as-list-ticket-on-the-live-board` | | |
| baseline, the board fixed (2027-01-01) | rust | off | 38372 (cold) | 953 | 19756 / 86235 | 20 / 2 / 11012 / 8 | 204 / 30 / 171 | |
| mid, own calls direct (2027-01-01) | js | on | 2786 | 3711 | 4015 / 26567 | 18 / 20 / 11036 / 8 | 262 / 404 / 159 | `#_direct` 8.0%; messages 4.7% of 1165 ms |
| lambdas direct (2027-01-01) | js | off | 2783 | 7154 | 7458 / 33313 | 39 / 42 / 11048 / 8 | 396 / 629 / 171 | of 2395 ms |
| lambdas direct (2027-01-01) | js | on | 2808 | 4184 | 4488 / 26813 | 20 / 22 / 11048 / 8 | 295 / 447 / 171 | `#_directAs` 9.0% of 1352 ms |

js's CPU under keys, by kind: messages (send, dispatch, match) 34.3%, the board's own code 26.6%, Text escaping and mapping 10.0%, equality 6.1%, List operations 5.6%, GC 4.3%. On erlang the board faults as it draws (the empty pattern), and the profile never goes quiet. On rust it faults as it starts (`as List[Ticket]`), so its keys paint nothing. The erlang and rust rows measure only startup, and each of their keys rows is taken again with the switch off once its fix lands, before that target's step.

The web board, `profile-web.mjs` (the board built for the browser and opened in headless Chromium on the live `.kanban`, 1614 cards), is timed from navigation start to its last change, 3 runs each. At the mid point, it takes 10115 / 10541 / 10629 ms with the switch off and 9421 / 9516 / 9810 ms with it on (the page reads `__bv_direct__` true), so the median falls 10541 to 9516.

At the mid point, js's CPU under keys with the switch on breaks down as: the board's own code 44.8%, Text escaping and mapping 16.6% (`_bv_text_unesc` 11.4%), and `#_direct` 8.0%. A direct call still makes a message's args and reply transforms, and those are now the largest cost a direct call adds.

At the lambdas step, on the same board as its rows (1632 reads, against the mid point's 1617), the web board takes 8297 / 8413 / 8725 ms with the switch off and 6641 / 6788 / 6845 ms with it on, so the median falls 8413 to 6788. One earlier off set was 8482 / 40971 / 30175 ms, and its two slow runs were left out as interference. A run's time is to the page's last change. Under keys with the switch on, js's CPU breaks down as: the board's own code 41.6%, Text escaping and mapping 15.5%, and `#_directAs` 9.0%.
