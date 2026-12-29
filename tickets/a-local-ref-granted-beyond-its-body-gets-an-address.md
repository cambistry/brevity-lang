---
created: 2026-12-01
---
# Decide: should a local ref granted beyond its body get an address?

From `a-ref-param-holds-a-granted-address-across-functions`.

Today: a local ref (`n *Integer = 0`) granted to a local lambda is shared in place; granted to any
other function (the actor's own method, a file-level function, one in another file) it is a compile
error, since a local has no address. An actor cell (`:~count`) and an entry (`c:[k]`) go by address.

Expect: not decided.

Decide: whether a local ref granted beyond its body gets an address (a hidden cell, or a temporary
actor living as long as the call), and build it if so; else keep the error and say why in a note.
