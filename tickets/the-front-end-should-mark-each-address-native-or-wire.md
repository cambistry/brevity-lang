---
title: "The front end should mark each address as native or Wire/Text"
---
# The front end should mark each address as native or Wire/Text

Today: every target holds an actor value by its address (js `BvAddr`, erlang `{bv_dyn, A, T}`, rust `Value::Actor` or a handle), and none is told where an address may be held as the actor itself.

Expect: as notes/messages-in-a-runtime-carry-values-as-held-2027-01-01.md decision 5, a front-end pass marks each site of an actor or function value: native (made or held in the program, held as a reference inside the runtime) or Wire/Text (a Text used to address an actor, decision 4; where it leaves the runtime). In the tree contract, with a `*.front.test.js`. Codegen reads the mark; it decides nothing.
