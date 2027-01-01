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

## Done (2026-12-31)

The open item settled by a run on each target, in the note's "Silent calls today, by target": js keeps
decision 3; erlang and rust run a silent self-call to its end, through its waits, before the caller
goes on, and its fault fails the caller. Decision 3 holds for every target; the gap is named on
`rust-calls-a-direct-call-directly` and `erlang-calls-a-direct-call-directly`, whose steps test both
rows. The branch changes only the note.

### Probed

On `main` (e054f7080), `note...` / `quiet...` / `boom...` then an append, the log replied:

| What | js | erlang | rust |
|---|---|---|---|
| silent callee, no wait | `ac` | `ac` | `ac` |
| silent callee waiting on another actor | `ac`, `acb1` after | `ab1c` | `ab1c` |
| silent callee faulting (`1 / 0`) | `acxd`, replied | `{"fault!":"error"}` | `{"fault!":"error"}` |

Not probed: a silent lambda or closure arm (none is written today), a silent call through a function value.
