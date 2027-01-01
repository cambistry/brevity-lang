---
title: "js should hold an actor in its runtime by reference, with no address rewrites"
after: the-front-end-should-mark-each-address-native-or-wire
---
# js should hold an actor in its runtime by reference, with no address rewrites

Today: an actor value is a `BvAddr`, its address relative to its holder (`#<:x>`); a message to another actor in the page is found by its address and has every address and tag rewritten into its frame (`runtime.js` `route`, `rewriteAddressStrings`, `rewriteTyTags`).

Expect: as notes/messages-in-a-runtime-carry-values-as-held-2027-01-01.md decisions 1 to 3, a native actor value is a reference that keeps its one address. A send by it is queued on its receiver and runs in its own turn; no lookup, no rewrite. An actor gone answers as it does by address, from that address. `==` is identity. Its address is written out, in the reader's frame, only where it's read as one: leaving the runtime, shown as Text, read as a Wire field. Function values likewise, as their arm and captures. A message from outside can't carry the inside's mark.
