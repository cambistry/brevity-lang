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
