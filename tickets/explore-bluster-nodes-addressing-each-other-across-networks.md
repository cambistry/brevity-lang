---
created: 2026-12-02
---
# Explore: how two Bluster nodes on different networks address each other

Conceptual. The case: a Bluster node on each of two workstations, passing Opre messages, not on
the same local network (both behind NAT). Builds on what the stack already is
(`notes/stack-and-origin-2026-11-24.md`): addresses relative to whoever reads them, parents
rewriting `from` at each hop, signed content-addressed payloads with hop-mutable headers kept
apart, a rare three-step node bind, and an edge as `hash(sort(a, b))`.

Expect: the two nodes reach each other as sections 1 to 3 describe. They state a proposed design,
not what the code does today.

## 1. The address is a petname, never a location

No global names. Each node gives the other a local petname, bound to its public key:

    // on the laptop
    { op: 'peek', to: 'studio:board', from: ':view' }
    // as the studio's board receives it
    { op: 'peek', to: ':board', from: 'laptop:view' }

`studio` means something only on the laptop, `laptop` only on the studio; each node's root
translates at the boundary, as any Opre parent does. The key is the identity, the petname its
spelling; no IP or port appears in an address. `'bluster://<key>'` is the absolute form, for
introductions only. (Zooko's triangle, solved the usual way.)

## 2. Introduction: a one-time ceremony

- **A wormhole code:** `bluster pair` on one machine prints `7-crossover-clockwork`; typed on the
  other, a PAKE (as magic-wormhole does) runs with its messages as DHT items under a key derived
  from the code, so no relay is needed. Inside it, the node bind, and each side picks its
  petname.
- **Or a QR code** carrying the key and a set of routes.

The edge record, `hash(sort(laptop, studio))`, is the relationship: both sides compute it without
coordinating.

## 3. Routes: serverless (the focus)

Decided (the user, 2026-12-02): serverless only, direct connection found through the DHT. Nothing
the user runs or rents stands between the nodes.

**One signed record per node and edge,** the node's route announcement:

    { "node": "<key>", "seq": 42, "expires": "…",
      "routes": [["udp", "[2001:db8::7]:4433"], ["udp", "203.0.113.9:51820"]] }

The highest `seq` wins wherever a copy came from; it's signed, so any copy can be checked.

**The DHT is the rendezvous.**
- Each node puts its record as a BEP 44 mutable item in the BitTorrent mainline DHT, which already
  has an ed25519 signature, a `seq` and up to 1000 bytes of value.
- Per edge: the item's `salt` is derived from the pairing's shared secret, so its key,
  `SHA1(pubkey + salt)`, can't be found or linked to the node without the secret. The value is
  encrypted to the peer, so the endpoints aren't public either.
- Items expire after about two hours: re-put on a timer and at once on an address change; the
  peer polls.
- Joining the DHT the first time uses its public bootstrap nodes; after that, the node's own cache
  of DHT nodes.

**The DHT is the STUN too.** A BEP 42 response carries the requester's address as the responder
saw it (`ip`). Several agreeing give the node's public address and port.

**Direct, easiest first:**
1. Ask the router: UPnP-IGD, NAT-PMP or PCP maps a port, and the announced endpoint is reachable.
2. IPv6: global addresses on both ends, no NAT, only stateful firewalls, which (3) gets through.
3. UDP hole punching: each side reads the other's endpoint from the DHT and sends to it at once.
   A fresh record from the peer is the signal to punch for a few seconds.
4. A hard (symmetric) NAT gives each destination its own port: try many ports at once, by the
   birthday paradox, as Tailscale does. Works for one hard NAT against an easy one.

**Keeping it.** NAT mappings last tens of seconds: a keepalive about every 25 s. QUIC over the
punched path gives reliable encrypted streams, and its connection migration keeps the session
across an address change (the session is the edge's, not the socket's). On a network change:
re-announce, punch again.

**The edge as an actor.** On each node, the edge (`hash(sort(a, b))`) is an Opre actor with a
subscribable `routes` cell: its own record and the peer's latest. The transports (UDP, the DHT)
are host actors beside it, as `Git` is beside the board, so the policy (which route, when to retry,
when to switch) is Brevity code that can be tested.

**The limit.** Symmetric NATs on both ends (carrier-grade NAT on both, two strict corporate
networks) leave no serverless path: a third party has to carry the traffic. Later, another node of
the user's own could be that party. Until then the node detects the case and says so plainly.

Open:
- Which key signs: the node's, or one per edge (each edge's routes unlinkable from another's)?
- How fast a moving laptop is found again, against how often the DHT takes a put.
- Both ends moving at once: each side's view of the other lags.

## Considered, not chosen

A relay (a node on a VPS or a Cloudflare Durable Object, holding both edges as an Opre parent) and
a store-and-forward mailbox (signed envelopes through a git branch or a shared folder, named by
digest under the edge hash). Each needs a server or a service the user runs or depends on.

## Hard parts

- **Ordering across a route change:** a message on the new path can overtake one still in flight
  on the old. A sequence number per edge, inside the signed payload; Opre's planned cross-actor
  transactions need it too.
- **Replay and staleness:** an old message or route record is still validly signed: an expiry,
  `seq`, or a set of digests seen.
- **A lost key:** the petname points at a dead key. Revoking and re-pairing; the other workstation
  could vouch for the new key (`Cosigned`).
