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
- **One-winner moves need no consensus.** Landing is GitHub's: a push to `main` that isn't a
  fast-forward is refused, its own CAS. A claim is optimistic: signed, stamped with a logical
  clock, broadcast; crossed claims of one ticket are settled by every node the same way (the
  earlier wins, ties by key), and the loser takes another. The cost, a message's latency of
  duplicate work.
- **The column order:** one author's signed document, last writer wins.
- **Every move signed** by a station key, delegated from a person's, from the project's root:
  capabilities as delegation chains (UCAN- or biscuit-like), checked offline by every client.
- **The nodes hold the state** (the user, 2026-12-05): each keeps the whole board, merges signed
  moves, refuses one whose chain doesn't hold, and settles crossed claims.
- **The hub onboards and queues:** a directory of projects and peers, and store-and-forward for a
  peer that's offline. No state of its own, no authority; hostile, it can only censor or stall.
  It may also run as a headless peer, always up, for new nodes to sync from, with no more say
  than any other.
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

- The claim rule's clock: Lamport, or hybrid logical (wall time bounded by causality).
- Who may claim in an open community: a capability granted, starting by the maintainer's invite.
- The landing lease: GitHub's refusal is the guard; whether stations still want a lease, only to
  avoid racing each other's suite runs, as a claim-like optimistic move.
- An offline station acts on a stale board and its claim fails on reconnect, as a refused push
  does now.

## Access (leaning: GitHub keys, the hub on Durable Objects)

- **A person is a GitHub user,** their keys GitHub's: `GET /users/<user>/ssh_signing_keys`, else
  `github.com/<user>.keys`, public, cached by hub and nodes. Moves are SSH signatures
  (`ssh-keygen -Y sign -n brevity-board`, git's SSH-signing format; agents and hardware keys
  work), ed25519 only at first, verified in a Worker by WebCrypto after parsing the SSHSIG blob.
- **A station has its own key,** delegated once by its person's: who it acts for, in which
  project, with which capabilities, until when. An agent station gets less (claim, file, ready).
- **A project's root is its maintainer's GitHub identity;** it grants capabilities (`<user>` may
  file / claim in `<project>`) and revokes them, each a signed move. An open project can grant
  filing to any GitHub key and claiming by invitation.
- **The Durable Object gates; the nodes decide.** Connecting is challenge–response over its
  WebSocket (a nonce signed by the station key, its chain shown); it relays only moves whose
  chain holds, and rate-limits. Every node checks again before applying. The object holds no
  secret.
- **Who participates, from GitHub** (GitHub can't be searched by key: a station names its user,
  and the key is checked against that user's). A participants file in the repo
  (`.board/participants`, users and capabilities, read with no token, joined by a pull request)
  serves as the override beside what's detected (below). A private repo: collaborators
  (`GET /repos/{o}/{r}/collaborators/{user}`), which needs a GitHub App's installation token, so
  the object holds a secret. Public org membership and contributors are weaker tests.
- **Participation detected from GitHub, unlocking moves** (the user, 2026-12-05: what the hub
  should find for itself). GitHub's `author_association` on a user's issue, pull request or
  comment, public: `OWNER`/`MEMBER`/`COLLABORATOR` (write access or org), `CONTRIBUTOR` (a commit
  merged before), `FIRST_TIME_CONTRIBUTOR` (a pull request open), `FIRST_TIMER`/`NONE`.
  Onboarding gives the hub something to read it from (a comment on a join issue, or the user's
  latest pull request). Also: a merged-PR count from search (10 a minute unauthenticated,
  cached), or the contributors list (one cached call). The ladder:
  - any GitHub key: a secondary attempt on any ticket, and filing into a secondary inbox (below);
  - `CONTRIBUTOR` (one merged pull request, i.e. an accepted attempt): a primary attempt, a claim
    (Queued → WIP) and ready (→ Review);
  - `COLLABORATOR`/`MEMBER`/`OWNER`: refresh others' tickets, land. The order stays the
    maintainer's.
  → Review carries the pull request's URL, checked open and the claimant's; → Done is the merge,
  seen by the hub. The participants file stays as the maintainer's
  override, to grant or deny beyond what's detected.
- **A ticket has attempts** (the user, 2026-12-05/06), for everyone, permissioned or not: a
  station may attempt a ticket another is working, or one already in Review. Each attempt has its
  own state (working, in review as a pull request, superseded); the ticket moves to WIP with its
  first. Permission decides whether an attempt can be *primary* (shown first, its review the one
  expected): an unpermissioned station's is always secondary; a contributor's claim is primary.
  An attempt reaching Review is a pull request checked to exist and be the attempter's; when the
  maintainer accepts one and it merges, the ticket is Done and the rest are superseded.
  Acceptance is the promotion: the user is then `CONTRIBUTOR`. Unpermissioned filing goes to a
  secondary inbox (follow-ups linked to their ticket, rate-limited), promoted or dropped by the
  maintainer. Leanings: the column follows the furthest attempt; attempting alongside is a
  deliberate act (its own key and command), `claim.mjs next` still skipping held tickets; an
  idle attempt lapses, as a claim does; a card collapses its secondary attempts to a count. The
  git board can have attempts first: `a-ticket-takes-several-attempts`.
- **The ticket stays one document; each attempt adds a tail** (the user, 2026-12-06). The ticket
  (problem, Want, decisions about the problem) is edited by any permissioned contributor. Each
  attempt's tail (blockers, progress, questions and answers about its solution, its pull request)
  is its own, signed by its attempter. Every tail is visible to every attempter, so parallel work
  cross-pollinates: another's questions, answers, progress and branch. Acceptance appends the
  winner's tail to the ticket as its record; superseded tails stay readable.
- **A tail is its station's and its operator's** (the user, 2026-12-06): written by the station
  and by the person running it (signed by the station key or the operator's key that delegated
  it), no one else. The operator answers the attempt's design questions in its tail; an answer
  about the problem goes in the ticket. Where the maintainer isn't the operator, the maintainer's
  say on the solution is review (accept or reject). A rejection closes the attempt: its tail read-only, its branch kept, the
  rejection a maintainer's move with its reason, shown with the tail. A fix is a fresh attempt
  from the ticket, a new tail and branch, which may link the rejected tail(s) as history. Tails
  are keyed by attempt (a station may attempt again).
- **Two tiers, from how GitHub takes code.** Pushing to the repo needs write access; anyone may
  fork a public repo and open a pull request from it with none. So: *contributors* (the
  participants file) file, claim, and ready on their fork, `review.mjs` pushing there and the
  ticket recording the pull request; *collaborators* (GitHub's write access) also push to origin,
  refresh any ticket in Review (a fork's branch only where the contributor allows maintainer
  edits), and land. A contributor's ticket in Review is theirs to keep current. CI on a fork's
  pull request runs with a read-only token and no secrets, a first-timer's after a maintainer's
  approval.
- **Rate limits:** unauthenticated calls are 60 an hour per IP, and Workers share their egress
  IPs. The object caches keys and the participants list (refreshed on an alarm, a failed check,
  or a push webhook for the file); a read-only fine-grained token raises the limit to 5,000.
- GitHub is the root of name → key for now; DIDs or CAM attestation can replace it without
  changing how moves are signed. Revocation: a key removed on GitHub, or the maintainer's signed
  revoke.

## Hosts

The hub asks little of its host: a directory, and queued delivery to subscribers. A log and a
CAS only if it also runs as a headless peer. Kept to that, the host can be swapped.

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
