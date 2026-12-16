---
created: 2026-12-16
---
# Investigate and learn from Bundle Protocol

Bundle Protocol (BPv7, RFC 9171) is the protocol of delay- and disruption-tolerant networking
(DTN): messages ("bundles") stored at each hop and forwarded when contact returns, over links
that drop for minutes or days (spacecraft, the "interplanetary internet").

Opre's messages are meant to survive physical and temporal partitioning. Worth studying for:

- **Store-and-forward and custody:** who holds a bundle while a link is down, and how
  responsibility for it passes hop to hop.
- **Lifetime and expiry:** how a bundle says how long it stays worth delivering.
- **Addressing:** endpoint IDs (`dtn:`, `ipn:` schemes) against Opre's perspective-relative
  addresses and their translation between frames.
- **What it lacks:** no atomicity across bundles, as DIDComm has none across messages
  (`investigate-and-learn-from-didcomm`). How a transaction context survives a partition is
  Opre's to design.
- **Security:** BPSec (RFC 9172) signs and encrypts blocks apart from the mutable routing
  parts, as Bluster keeps hop-mutable `from`/`to` apart from the signed payload.

RFC numbers are from memory: confirm them first.
