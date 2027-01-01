---
created: 2026-12-31
after: a-direct-call-keeps-what-a-message-means
---
# The lowered tree should mark each call that may go direct

The second step of `optimize-and-or-inline-local-self-call-messages`, by the rules of `a-direct-call-keeps-what-a-message-means` (notes/local-calls-go-direct-2026-12-31.md).

Today: every call's `to` is lowered (`{ kind: 'static' | 'value' | 'self', … }`, notes/every-call-is-a-message-2026-12-24.md decision 9) and every function value's arm is named (src/fn_arms.js), but nothing says which self-calls have a fixed target.

Expect:
- A front-end pass, after the call requirements (public, protected, EXTERNAL-inherited, overrides) and the arms are settled, marks each call to self whose target is fixed: the arm it reaches, and what the callee needs of the call (the calling scope, captures, whether it's silent); and each function may-wait or never-waits, over the call graph (the note's decision 1).
- Behind `BREVITY_DIRECT` / `direct`, off by default, as `BREVITY_FLATTEN` is (index.js `flattens`); with it off, the tree is as today.
- The mark is in the tree contract (src/tree_contract.js) and printed by `printContract`; front tests (`*.front.test.js`) of each kind of call marked and each kind left a message.
- No codegen change: every target ignores the mark until its own step.
