---
created: 2026-12-02
---
# Explore: how two Bluster nodes on different networks address each other

Conceptual. The case: a Bluster node on each of two workstations, passing Opre messages, not on
the same local network (both behind NAT). Builds on what the stack already is
(`notes/stack-and-origin-2026-11-24.md`): addresses relative to whoever reads them, parents
rewriting `from` at each hop, signed content-addressed payloads with hop-mutable headers kept
apart, a rare three-step node bind, and an edge as `hash(sort(a, b))`.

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
  other, a PAKE (as magic-wormhole does) runs through a relay that sees only ciphertext. Inside
  it, the node bind, and each side picks its petname.
- **Or a QR code** carrying the key and a set of routes.

The edge record, `hash(sort(laptop, studio))`, is the relationship: both sides compute it without
coordinating.

## 3. Routes hang off the edge, and change

The edge holds signed route announcements ("reach me at …"), which either side updates; a laptop
that moves re-announces, and `studio:board` never changes (mobile IP's and QUIC's connection IDs,
a layer up). Tried in order, as ICE does:

1. **Direct:** IPv6, often with no NAT, or UDP hole punching after a rendezvous.
2. **Published endpoints, no server:** a signed mutable record in the BitTorrent mainline DHT
   under the node's key (BEP 44, as Pkarr does). The key already bound is the lookup key.
3. **A relay that's just a parent:** a small node (a VPS, a Cloudflare Durable Object) holding
   both edges. Parents rewrite addresses anyway, so it's one more hop in the tree; it can't forge,
   since the payload is signed apart from the headers it rewrites.
4. **Store-and-forward mailbox**, below.

## 4. The mailbox: delivery through anything that syncs

Messages are signed and content-addressed, so the store needn't be trusted: it can't forge, and
can't reorder unnoticed.

- **A git branch,** as `.kanban` syncs the board: each node commits envelopes to
  `bluster/<edge-hash>`, named by digest, and pulls the other's. Seconds of latency, no
  infrastructure, through any firewall.
- **A shared folder** (iCloud Drive, Dropbox): an envelope per file, named by digest, the receiver
  watching it. Opre's `Dir` subscriptions could make this transport a Brevity actor.

Named by the edge hash, the store sees an opaque ID, not who is talking. Named by digest, a message
that arrives by two routes is one.

## For two workstations

Pair once with a wormhole code; publish endpoints in the DHT and try direct; fall back to a
git-branch mailbox; add a relay when needed. Programs write only `studio:board`.

## Hard parts

- **Ordering across routes:** a direct message can overtake one still in the mailbox. A sequence
  number per edge, inside the signed payload; Opre's planned cross-actor transactions need it too.
- **Replay and staleness:** an old envelope is still validly signed: an expiry, or a set of
  digests seen.
- **A lost key:** the petname points at a dead key. Revoking and re-pairing; the other workstation
  could vouch for the new key (`Cosigned`).
