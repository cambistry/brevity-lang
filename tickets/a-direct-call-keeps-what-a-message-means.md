---
created: 2026-12-31
---
# Decide what a direct call keeps of a message, and which calls may go direct

The first step of `optimize-and-or-inline-local-self-call-messages`: the rules the pass and every target follow.

Today: decided by the user (2026-12-31), in notes/local-calls-go-direct-2026-12-31.md:
1. A turn opens only at a real wait, however deep; the pass marks each function may-wait or never-waits, and on js a never-waits function is called plainly, with no `await`.
2. What of the message a callee reads is passed to it, and only that (`(:fr)` first).
3. A silent call keeps its timing.
4. A fault reaches `catch` as the same error.
5. Own functions, lambdas and closure arms go direct; overloads, run-time addresses, EXTERNAL-inherited and overridden functions stay messages.
6. A direct call isn't traced as a message.
7. `BREVITY_DIRECT` / `direct`, off until green both ways.
8. Recursion goes direct; the stack is the target's.

Expect: the one open item settled: whether rust and erlang run a silent self-call as js does (up to its first wait, then back to the caller). Check each target's generated code and a run, and record the answer in the note; where a target differs, its step keeps decision 3's order.
