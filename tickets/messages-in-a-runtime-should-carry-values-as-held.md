---
title: "Epic: messages inside one runtime should carry values as the program holds them"
children: the-front-end-should-mark-each-address-native-or-wire, js-should-hold-an-actor-in-its-runtime-by-reference, js-messages-in-its-runtime-should-carry-values-as-held, rust-messages-in-its-runtime-should-carry-values-as-held, erlang-messages-in-its-runtime-should-carry-values-as-held
---
# Epic: messages inside one runtime should carry values as the program holds them

Today: a message that stays in one runtime (to another actor there, through a function value, a subscription's replay) is built as the wire's. On js, its args are tagged, its Text escaped, its Lists and Maps put in wire form and built back, its reply tagged and walked again, and the page's router rewrites every address and tag into the receiver's frame. An actor value is its address (`BvAddr`). The web board's reload spends about 60% of its 14 s building, walking and reading messages (most of them to itself, which `optimize-and-or-inline-local-self-call-messages` makes direct calls).

Expect: as notes/messages-in-a-runtime-carry-values-as-held-2027-01-01.md decides. Inside one runtime a message is still a message (queued, its receiver's own turn), but carries its values as the program holds them: an actor as the actor itself, keeping its one address; a List, a Map, a typed value as themselves. An actor gone replies from its address, as by address. `==` on actors is identity. A Text that addresses an actor travels as Text. The front end decides where an address is native and where Wire/Text; each target decides how. A message is built in wire form only where it leaves the runtime, or as far as a callee reads Wire.
