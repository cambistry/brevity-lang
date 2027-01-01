---
title: "rust messages in its runtime should carry their values as held"
after: the-front-end-should-mark-each-address-native-or-wire
---
# rust messages in its runtime should carry their values as held

Today: rust builds each message between its actors as a `serde_json::Value` tree, a held actor called by its handle (`<class>/<id>`, `child_dispatch`) or by its address.

Expect: as notes/messages-in-a-runtime-carry-values-as-held-2027-01-01.md, looked at first (its Open): where a message can skip its JSON tree and carry its values as held, and an actor by reference, keeping its one address; the rest of the note's decisions as on js.
