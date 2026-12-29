---
created: 2026-12-01
---
# Design: ref params in service documents

From `a-ref-param-holds-a-granted-address-across-functions`.

Today: a ref param crosses the wire as the granted address tagged with its ref type (`ty:
[["*Text"]]`, a doc's signature `x *Text`) as a default.

Expect: not decided.

To settle: how a service document states a ref param (the sigil in the signature, a capability
section, or something else), what the receiver checks on arrival (the address's kind, its value
type, whether it's writable), whether a doc can publish a function that takes a grant at all,
and how that interacts with doc versioning (`$extend` refuses a newer doc) and with grants
generally (`design-where-a-host-s-grants-come-from`).
