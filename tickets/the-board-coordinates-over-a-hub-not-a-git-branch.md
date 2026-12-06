---
created: 2026-12-05
---
# The board coordinates over a hub, not a git branch

Raised by the user (2026-12-05): the board, today coordinating two stations through the `kanban`
branch on GitHub, should run an open-source community's work over a small hub (a message queue
and a directory) built on Brevity and opre, then other projects'. It exercises what the language
is for: addressed actors across trust boundaries, subscription, and capabilities as types.

## The problem

Decentralized multi-station state coordination against real cryptographic security (the user,
2026-12-05). The board makes it small:

- **Commuting moves** (filing, a ticket's text, a Blocked section): per-ticket signed append-only
  edits, merged without coordination.
- **One-winner moves** (a claim, the landing lease): the only consensus points, each a CAS on one
  key under one ordering authority per project.
- **The column order:** one author's signed document, last writer wins.
- **Every move signed** by a station key, delegated from a person's, from the project's root:
  capabilities as delegation chains (UCAN- or biscuit-like), checked offline by every client.
- **The hub an untrusted relay:** it orders and relays, and can't forge; hostile, it can only
  censor or stall, and another can replay the signed log.
- **Acceptance** comes in as a signed observation of GitHub's merge, by a key the project trusts.

## Settled

- **GitHub keeps the code:** branches, review, acceptance and landing. Who may accept is
  GitHub's permission; the hub doesn't recreate GitHub.
- **The hub takes what the `kanban` branch holds:** tickets, the lists, claims, and discovery
  (projects, stations, open work).

## What the branch does now, and the hub's equivalent

- A claim that wins when its push isn't refused: a compare-and-swap, an ordered queue or a CAS
  on a hub actor's cell.
- `git pull`, and the board watching `.kanban`: `$sub` on the hub's lists and tickets, as the bv
  board already subscribes to its Dir.
- GitHub auth: a signed identity per person and station (CAM attestation, principal apart from
  the process acting for it).
- The rules the scripts and `memory/` enforce (a station claims, readies, files; never accepts):
  capabilities a project grants. Acceptance shows on the hub from GitHub (a merge seen, the
  ticket to Done), not from a station's say-so.

## Open

- Who orders messages: one hub per project, federated hubs, or none (consensus, to avoid).
- Who may claim in an open community: a capability granted, starting by the maintainer's invite.
- The landing lease guards GitHub's `main`: GitHub's (branch protection, a merge queue) or a hub
  lease that only orders stations.
- An offline station acts on a stale board and its claim fails on reconnect, as a refused push
  does now.

## Hosts

The hub asks little of its host: an append-only table of signed moves, a CAS on two kinds of key,
and subscriptions. Kept to that (verification in the clients, the CAS behind one call), the host
can be swapped.

- **Supabase** (the user's first thought, 2026-12-05; own hosting when outgrown): moves as rows,
  the CAS a conditional update or a unique insert, Realtime for subscriptions, RLS and edge
  functions as a coarse first gate. Postgres underneath, so it migrates.
- **NATS JetStream:** KV update-if-revision is the CAS, streams the log, native subscriptions;
  ed25519 keys with account → user delegation are already capability chains. One binary.
- **Cloudflare Durable Objects:** one object per project, single-threaded, the ordering authority
  as such; WebSockets for subscriptions.
- **PocketBase / Turso:** Supabase-like, lighter, the easiest path to self-hosting.
- Prior art, not hosts: Nostr (signed events over untrusted relays, no one-winner moves),
  Radicle (p2p git, signed refs, collaborative objects for issues), ATProto (DIDs, signed repos,
  Lexicons).

## A path

1. The board's storage behind one interface (`claim.mjs`, `review.mjs`, `land.mjs`,
   `refresh.mjs`, the bv model's `sync.bv`; `~/code/kulakanban` runs the same scripts).
2. A second backend: a hub actor in Brevity on opre, over the wire, its first users this
   cluster's stations.
3. The workflow's rules as capabilities.
4. Discovery, then a second project, then outside contributors.
