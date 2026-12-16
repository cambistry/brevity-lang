---
created: 2026-12-16
---
# Investigate and learn from DIDComm

DIDComm (Decentralized Identity Foundation, v2): messaging between DID-identified parties, no
central authority. Close to Opre in places; worth studying for:

- **Envelope:** `id`, `type`, `from`, `to`, `thid` (thread), `pthid`, `body`, against Opre's
  `id`, `to`, `fr` and a reply's link to its request.
- **Threading:** how `thid`/`pthid` tie a conversation together, against Opre's call chain and
  the planned transaction context (`tx`).
- **Message-type registry:** DIDComm protocols are shared `type` URIs, an open counterpart to
  Opre's small set of reserved op names (`$set`, `$as`, `$tap`, …).
- **Delivery through intermediaries:** mediators and forwarding, against Opre's address
  translation between frames.
- **What it lacks:** no atomicity across messages. Opre's transactions would sit where DIDComm
  has none.

Spec: https://identity.foundation/didcomm-messaging/spec/v2.1/
