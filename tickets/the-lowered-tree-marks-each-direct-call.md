---
created: 2026-12-31
---
# The lowered tree should mark each call that may go direct

The second step of `optimize-and-or-inline-local-self-call-messages`, by the rules of `a-direct-call-keeps-what-a-message-means` (notes/local-calls-go-direct-2026-12-31.md).

Today: every call's `to` is lowered (`{ kind: 'static' | 'value' | 'self', … }`, notes/every-call-is-a-message-2026-12-24.md decision 9) and every function value's arm is named (src/fn_arms.js), but nothing says which self-calls have a fixed target.

Expect:
- A front-end pass, after the call requirements (public, protected, EXTERNAL-inherited, overrides) and the arms are settled, marks each call to self whose target is fixed: the arm it reaches, and what the callee needs of the call (the calling scope, captures, whether it's silent); and each function may-wait or never-waits, over the call graph (the note's decision 1).
- Behind `BREVITY_DIRECT` / `direct`, off by default, as `BREVITY_FLATTEN` is (index.js `flattens`); with it off, the tree is as today.
- The mark is in the tree contract (src/tree_contract.js) and printed by `printContract`; front tests (`*.front.test.js`) of each kind of call marked and each kind left a message.
- No codegen change: every target ignores the mark until its own step.

## Done (2026-12-31)

- **The pass,** `src/direct_calls.js` `markDirectCalls`, after `lowerCaptures` (src/compile_ast.js), run
  only with `direct: true` or `BREVITY_DIRECT=on` (index.js `directs`; `direct: false` or `=off` turns
  it off). Off, the tree is as it was.
- **`direct`** on a FunctionCallExpr, an OverExpr, a ReduceExpr or a SortByExpr whose target is fixed:
  `{ arm, scope?, captures?, silent? }`. Fixed: an own function with one clause, that no class built on
  its actor redeclares, that no lower layer answers, and, in an actor another file may extend (those
  `lowerBlockDelegation` delegates for), one no extender can redeclare (`#`); a local lambda (a
  function-bound name, never bound again); a List function's function in place, or by `&` to either.
- **`mayWait`** on every FunctionDecl and Function: it sends a message it waits on (a node with a `to`
  not marked direct, a subscription, a set on another actor written `<--`), or directly, not silently,
  calls one that may; a cycle settles from "never waits".
- In the contract (src/tree_contract.js), printed by `printContract`; front tests in
  `__tests__/front/functions/direct_calls.front.test.js`, and the contract test's rows.
- Left as messages though fixed, filed: an inherited function a layer of the same actor answers, and a
  lambda given to a List function by name (`an-inherited-function-and-a-lambda-given-by-name-go-direct`,
  top of To Do).

### Probed

| What | Result |
|---|---|
| own call, `(:fr)` callee, silent calls, local lambda with captures, `List.map`/`over` in place and `&double`, `reduce`, `List.sort` | each `direct` to its arm (front test) |
| overridden `h`, overload `f`, published class's `g`, a param's function value, a construction, a call on another actor | messages; `k` and `#q` beside them direct |
| `mayWait`: a send, a relay of one, a silent call of one, `b <- n` / `b <-- n`, mutual recursion | as the front test's row |
| the js project with `BREVITY_DIRECT=on` (the pass on every program; codegen ignores the marks) | 5133 of 5133 |
| five probe programs compiled on js, erlang and rust, switch on and off | output identical on each |
| front project, switch off | 6055 of 6055 |

Not probed: erlang and rust projects with the switch on (their codegen reads no mark; the identical
output above stands for it).
