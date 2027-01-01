---
title: "erlang messages in its runtime should carry their values as held"
after: the-front-end-should-mark-each-address-native-or-wire
---
# erlang messages in its runtime should carry their values as held

Today: erlang holds an actor by its address (`{bv_dyn, A, T}`) and sends terms to a pid (`Pid ! {bv_dispatch, …}`), which the VM copies between processes as any Erlang message.

Expect: as notes/messages-in-a-runtime-carry-values-as-held-2027-01-01.md, looked at first (its Open): whether an actor held natively is its pid with its one address, and what of the wire form a message between processes in one VM can skip; the rest of the note's decisions as on js.
