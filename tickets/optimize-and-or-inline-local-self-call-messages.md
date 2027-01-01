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
