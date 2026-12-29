---
created: 2026-12-17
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
