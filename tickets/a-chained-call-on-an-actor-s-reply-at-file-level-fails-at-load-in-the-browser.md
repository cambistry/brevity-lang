---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-chained-call-on-an-actor-s-reply-at-file-level-fails-at-load-in-the-browser
---
# Fix: a chained call on an actor's reply at file level fails at load in the browser

Problem: in a browser file, `document.body().append!(panel)` compiles, but the page fails to boot: `brevity.js bootstrap error: TypeError: child._receive is not a function`.

Binding the reply first works today:

```brevity
body = document.body()
body.append!(panel)
```

Repro: the README's live-template example with the last two lines joined, run through `loadTestPage` (found while writing root-readme-a-conception-of-the-language).

Expect (the user, 2026-12-29): the chained form works, as the bound form does.

## Cause (2026-12-29, read in the generated code)

`this.#childSend(this.#send("body", "document").then(…), [[panel], "append!"], …)`: the first call's
promise is passed as the actor, never awaited. The bound form awaits it and sends to the address.
`#childSendChain` (src/codegen/javascript/classes.js) awaits its receiver, but `isChainReceiver`
(src/codegen/javascript/expressions.js) picks it only when the first call ends in `!` or is on a held
child, not for a dependency's reply.

The same code is generated in a handler's body, and by the js target, so it's likely not only file
level nor only the browser. Tests: both places, on every target, with a dependency whose reply is an
actor. Which kind of call it is belongs in the front end (`to`), not a wider `isChainReceiver`
(notes/codegen-decides-nothing-2026-12-22.md).

## Done

On `t/a-held-actor-is-reached-wherever-it-is-held`, this child's commit, tests only: fixed by the commit of
`an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly` (child 5). There, js's call on a
receiver that is a call takes that call's reply, waited for, as its one value (`awaitSendValue` where the
receiver's code is send code, `isSendCode`). `document.body()`'s `this.#send(…).then(…)` is send code. At
child 4's commit both tests fail (js: the chained step; dom: "bootstrap error: TypeError: child._receive is
not a function"); at this child's they pass.

**Where it's decided (for review):** the front end gives each link `to: { kind: 'value' }`; that a value
receiver which is a call is the reply's one value is read by each codegen off the node (js
`expr.object.type === 'DotCallExpr'` with `isSendCode`; rust `instancePackedReplies`; erlang `packedReplies`),
each for its own form of a reply (a promise, a packed list, a packed pair). No `isChainReceiver` widening.
The rule itself, a call's reply taken as its one value, is the same on each.

| | js | erlang | rust | browser | dom |
|---|---|---|---|---|---|
| `Doc.body().inner_html()`, in a handler | `"Hello"` | the same | the same | the same | `"Hello"` |
| bound first | `"Hello"` | the same | the same | the same | |
| `document.body().inner_html()` at file level | | | | | `"Hello"` |

Tests: `__tests__/services/chained_reply.test.js` (a doc whose `body` replies an instance of its class `El`),
js, erlang, rust, browser; `__tests__/browser/chained_reply.dom.test.js`, at file level and in a handler.
At file level on the shared targets a dependency's call runs as the actor loads, before a test's first
step, so only the page holds that case.
