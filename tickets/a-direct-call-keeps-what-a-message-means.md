---
created: 2026-12-31
blocked: design
---
# Decide what a direct call keeps of a message, and which calls may go direct

The first step of `optimize-and-or-inline-local-self-call-messages`: the rules the pass and every target follow, settled in a note.

Today: what a self-message carries is defined only by what each target's runtime does. On js (`#selfSend`, src/codegen/javascript/classes.js): the reply tagged and escaped then decoded; `fr: '__self'` and `_scope`, the calling scope a callee reads as `(:fr)`; `_cap`, a closure construction's captures; a silent call dispatched and not waited on; a fault as an error reply.

Expect: a note (`notes/local-calls-go-direct-<date>.md`) that decides:
- What a direct call keeps: the reply and its `ty` (decision 5 of every-call-is-a-message), the calling scope, captures, a silent call's timing, a fault's op and message as the caller's `catch` sees them.
- Which calls may go direct: an own function whose source is in the program, a lambda, a closure's arm; not an overload chosen at dispatch, nor a function a subclass may override (or a direct call through the instance's class), nor one inherited from an EXTERNAL class, nor one reached through a value whose address is read at run time.
- Turns: a direct call opens no turn. On js that removes interleavings a self-message allowed (notes/open-turns-in-practice-2026-12-05.md) and adds none: whether that keeps the meaning of "a turn may open at an await" is the user's to decide.
- The switch's name and its default, as `BREVITY_FLATTEN` (index.js).

## Blocked (2026-12-31)

Each question is central design (addressing, what an actor's turn is): no defaults. What each target
does today: rust's `self_send` already calls `handle_op` inline, in the caller's turn, a fault
unwinding to the caller; erlang waits only at wire waits; js sends through `#selfSend`/`#dispatch`,
awaiting a pending promise, a silent call dispatched and not awaited.

1. **Turns.** (A) A direct call opens no turn, on every target: own calls, lambdas and closures run to
   completion in the caller's turn, and a turn opens only where the source waits on another actor.
   That is rust's and erlang's behaviour today, and it removes the interleavings js alone allowed
   (open-turns-in-practice-2026-12-05.md, its first question). (B) A direct call keeps js's await, so
   js's turns open where they do today, and the pass changes delivery cost only. **Lean A**: where a
   turn opens should be the program's, not the codegen's, and A makes the three targets agree.
2. **A silent call's timing.** (A) It runs inline, at the call, before the caller goes on (rust
   today). (B) It runs after the caller's turn ends, as a message to self queued behind it. **Lean
   A** with 1A; B keeps a queue only to preserve an order no target promises.
3. **Which overridable calls go direct.** The program is closed: every subclass is in it. (A) A call
   to a function that no class in the program overrides, and that no EXTERNAL class supplies, goes
   direct; an overridden one stays a message. (B) Only functions that can't be overridden (file- and
   singleton-level, private to a class) go direct. **Lean A**: it's what "target fixed in the front
   end" means, and the board's hot calls are in classes.
4. **The switch.** `BREVITY_DIRECT`, as `BREVITY_FLATTEN`: off by default until
   `direct-calls-are-on-by-default`; `on` turns it on. **Lean that.**

The rest is settled by the epic's Expect: the reply and its `ty` as a message's, the calling scope
(`(:fr)`), captures, a fault as the caller's `catch` sees it; no arm removed. Done: nothing yet. Next:
the note `notes/local-calls-go-direct-<date>.md` from the answers, then `the-lowered-tree-marks-each-direct-call`.
