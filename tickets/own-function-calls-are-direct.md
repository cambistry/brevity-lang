---
created: 2026-12-02
---
# js should call an own function directly where the tree marks it

A step of `optimize-and-or-inline-local-self-call-messages`. Split from `known-object-shapes-compile-to-slots` (the user, 2026-12-02: "Direct call optimization will be a separate epic").

Today: by its measurement, 60,000 local calls and 20,000 destructures take ~320 ms on js and ~360 ms on rust, ~7 ms on erlang. On js, ~70% of it is the message machinery an own call goes through as a message to self: `#selfSend`, `#dispatch`, `receive`, tag checks, `_bv_text_map`, `_bv_unwire_reply`; containers are ~15%. An attempt inside js codegen was rejected (`js-calls-a-local-function-directly`) and undone.

Expect:
- Each own function gets a direct entry on js (plain args in, plain values out) beside its dispatch arm, which stays for the wire, inherited and outer calls.
- A call the tree marks direct (`the-lowered-tree-marks-each-direct-call`) uses the direct entry; codegen decides nothing of which.
- What the call keeps is the rules' (`a-direct-call-keeps-what-a-message-means` (notes/local-calls-go-direct-2026-12-31.md)): the reply and its `ty`, the calling scope, a silent call's timing, a fault.
- The suite passes with the switch on and off; the bv board's and the web board's profiles (`node kanban/profile-bv.mjs`; site/board/ on a local mirror) measured both ways.

## Done

On js, a call the tree marks direct (`expr.direct`, child 2's `markDirectCalls`) calls a direct arm of its class, `#_arm_<fn>(message)`, and not `#selfSend`. This covers a call for its reply (`genOwnCallReply`) and a launch (`genLaunch`, as `#_directSilent`). The arm is the function's dispatch arm run alone, outside the `ifChain`: the same prelude, unwiring, guard and body, the same `bad_op` / `unhandled` / fault replies, with `binding.fault` called as dispatch calls it. Codegen chooses no call: it builds an arm only for a call the tree marked.

- **What is kept** (notes/local-calls-go-direct-2026-12-31.md): `#_direct` applies the same args and reply transforms as `#selfSend`, as a message's reply would. This covers the `ty` from the call's tags, Text escaping, the self tag's normalisation, `_bv_unwire_reply` and `_r._ty`. The transforms stay because the round trip isn't the identity. `_bv_tagged` and then `_bv_unwire_reply` give a List of one back as its element, and cells come back as an array, so passing values as the program holds them would change what it holds. The calling scope goes as `_scope`, and an answering function's `_ans` is threaded through `answeringReads`. A reply of `undefined` (no reply) is a promise that never settles, as an unanswered message is. A silent call (`expr.direct.silent`, or a function in `silentFns`) catches its fault, as a launch does. A fault reaches the caller's `catch` as the same `{ [op]: bvEx }`.
- **Not done:** decision 1, a never-waits callee called with no `await`. Every direct call is still `await`ed, and it still makes its message's transforms. Both go to the follow-up, `a-direct-call-passes-values-as-the-program-holds-them`, whose question is whether the message round trip's normalisation is part of what a value means.
- **The switch reaches the browser.** `directs()` is in `src/direct_switch.js`, a module with no imports that `index.js` re-exports. The browser harness imports it and adds `globalThis.__bv_direct__ = true` to its pages, and `brevity.js`'s `compile()` reads it. Importing it from `index.js` or `direct_calls.js` made an import cycle: the first hung as the targets loaded, and the second read `CLASS_SELF` before it was initialised.
- **A rename for the decides-nothing scan.** The dispatch parts' field is `code`, not `block`, because `block` is a tree field name and the scan flagged the direct arms' read of it. The allowlist lost `genClass` `read:block`.
- **Structure:** no per-target decision is added. Which calls go direct is the tree's. rust and erlang ignore the mark until their steps, and `same.mjs` shows their code is identical with the switch off and on.

### Probed

| Probe | Switch off | Switch on |
|---|---|---|
| `silent/s.bv`: a launch waiting on another actor | `run` `ac`, then `read` `acb1` | the same |
| `silent/f.bv`: a silent call that faults | `ac`, `acxd`, `acxd` | the same |
| `d3/own.bv`: own calls, recursion, a Text reply, typed replies | `[3,120,"[\\#<x>]",3,12]` typed `Integer, Integer, Text, Integer, Integer` | the same; 7 `#_direct(` in the generated code |
| `same.mjs`, erlang and rust | | generated code identical off and on |
| js project | green (readying) | 5133/5133 |
| browser: higher_order, reduce, conditional_return | green | 86/86; the pages read `__bv_direct__` true |
| profiles | see the parent's `## Profiles` | js keys' CPU 2240 to 1165 ms; web board 10541 to 9516 ms |
