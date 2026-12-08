---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-call-typing-loop-is-bounded
---
# The call-typing loop is bounded

From review of `js-a-list-mapped-from-instance-calls-in-a-class-replies-a-cons-list` (accepted
2026-12-08 with this follow-up).

That ticket made `markCallResultTypes` (src/call_types.js) type the sends again until none
changes: `do { … } while (typed > 0)`, since a send typed can type the function it's in, and so a
send to it in an actor already gone over. It counts only real changes, so it ends when types
settle; nothing guarantees they do. A send whose type flipped between two would hang the compiler.

Want: a bound on the rounds (a few more than the deepest chain a program could need, or the
number of sends), and past it an internal compiler error that says the call types didn't settle,
naming a send still changing. A guard, not a fix: no program is known to reach it.

Tests: none natural; the existing call-typing tests stay green.
