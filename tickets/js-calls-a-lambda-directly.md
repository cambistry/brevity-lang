---
created: 2026-12-04
---
# js should call a lambda and a closure directly where the tree marks it

A step of `optimize-and-or-inline-local-self-call-messages`: the rest of js, after `own-function-calls-are-direct`.

Today: a lambda written in place (`List.map(xs) (x) -> …`, `over`, `filter`, `reduce`, `sort`: one call per element) is an arm of `#dispatch`, not a method, and each call of it is a message to self; so is a closure's call, which carries its construction's captures (`_cap`). A reply in wire form (a typed value, named fields, a List of those) is built as the wire form and read back by its tags.

Expect:
- A lambda and a closure the tree marks direct are generated as direct entries and called so, a closure's captures and its address's `(:fr)` kept.
- A direct call's reply is the in-process value, the same as the wire form read back.
- What the call keeps is notes/local-calls-go-direct-2026-12-31.md's: a lambda that never waits is called plainly, one that may wait is awaited.
- The suite passes with the switch on and off, and the web board's profile is measured both ways.

## Done

On js, a lambda or closure the tree marks direct is called by its own arm, `#_arm_<path>`, and not through `#selfSend`. That covers a call by the name that holds it (`f(3)`), and a List function's call of its function, in place or by reference (`over`, `reduce`, `sortBy`). The arm is the lambda's dispatch part run alone. Its overloads share one path, so they are chained in one arm. It takes its construction's captures from the call's `_cap`, as dispatch does. `#_direct` reads a lambda's address as `#selfSend` does: `_localFn` at its root path, then the arm and `_cap` (`_bv_arm`, `_bv_cap_key`). Own functions and lambdas alike are keyed by the tree's `direct.arm`, so codegen looks up no name.

- **A lambda js holds as a closure** (one that reads a cell declared in its function) has no arm. `ctx.directArm` gives none, and its call is already to the JS closure. That is how js holds a value, not a choice of which calls go direct.
- **A call to a function that replies nothing is silent, in the tree.** `src/direct_calls.js` `repliesNothing` covers a name ending `.`, a body ending `.` with no reply, and a lambda typed `-> .`. `direct.silent` holds it for every target. Child 3 checked js's `silentFns` at the call, and that check is gone. Without this rule, a waited call to `apply! = (x) -> last <- x .` never settled, since no reply comes. js's `silentFnNames` still decides the same for the message path.
- **`once(…)` keeps a direct call's reads plain.** A direct call is written `#_direct(arm, …)`, with no answering context. `answeringReads` makes it `#_directAs(_bv_ans, …)`, and `plainReads` (`once`) makes it `#_directAs(null, …)`, as with `#selfSend` and `#_selfRead`. Child 3 wrote `#_direct(null, …)`, which `answeringReads` turned into the subscription's context even inside `once`. So an own call or a lambda in `once(…)` would have subscribed with the switch on (`once` › a lambda written in once).
- **The contract:** `Direct.arm` (`src/tree_contract.js`), since codegen reads `direct.arm`.
- **Structure:** which calls go direct, and which are silent, is the tree's. js decides only how it holds a lambda (an arm, or a closure).
- **Not done** (as in child 3, `a-direct-call-passes-values-as-the-program-holds-them`): a direct call keeps its message's transforms and its `await`.

### Probed

| Probe | Switch off | Switch on |
|---|---|---|
| `d4/lam.bv`: `over` in place and by `&double`, `reduce`, a local lambda, a closure by name and in `over`, Text escaping, a lambda that sends | `[2,3,4]`, `[2,4,6]`, `24`, `42`, `{r:10, xs:[8,9]}`, `["[\\#<x>]","[a\\\\b]"]`, `[101,102]` | the same, typed the same; 8 direct arms, no lambda call through `#selfSend` |
| `d4/lam2.bv`: a lambda in a nested class, a recursive lambda, `over` for its effects, a faulting lambda | `[1,4,9]`, `120`, `6`, `{"faults":"error"}` | the same |
| front | 6064/6064 | (the tree's) |
| js project | 5136/5136 | 5136/5136 |
| browser: higher_order, silent, closures_per_construction, lambda_value, over, reduce, once, lexical_scope | | 190/190; the pages read `__bv_direct__` true |
| profiles | see the parent's `## Profiles` | js keys' CPU 2395 to 1352 ms; web board 8413 to 6788 ms |
