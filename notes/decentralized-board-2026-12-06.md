# A decentralized board — 2026-12-06

Designed with the user, 2026-12-05/06. The board (`kanban/`, the bv board) coordinates this
cluster's stations through the `kanban` branch on GitHub. This note is its next shape: an open
community's work coordinated among peers, with a small hub for onboarding and queuing, then
other projects'. Exploratory: the decisions below are the user's; the rest is leaning or open.

It is the right dog food. The problem is decentralized multi-station state coordination against
real cryptographic security: addressed actors across trust boundaries, subscription, and
capabilities as types, which is what Brevity and plover are for.

## Decisions

- **GitHub keeps the code:** branches, review, acceptance and landing. Who may accept is
  GitHub's permission. The board doesn't recreate GitHub.
- **The nodes hold the board's state;** the hub holds none. Each node keeps the whole board,
  merges signed moves, refuses one whose capability chain doesn't hold, and settles crossed
  claims.
- **The hub onboards and queues:** a directory of projects and peers, and store-and-forward for a
  peer that's offline. It has no authority. It may also run as a headless peer, always up, for
  new nodes to sync from, with no more say than any other.
- **The hub on Cloudflare Durable Objects** (leaning): one object per project, its WebSockets the
  subscriptions, its SQLite the key set and the queue.
- **Identity from GitHub:** a person is a GitHub user and their keys are GitHub's.
- **Participation detected from GitHub unlocks moves;** an unpermissioned GitHub account can
  still work (below).
- **A ticket has attempts,** for everyone, permissioned or not.
- **The ticket is one document; each attempt adds a tail,** owned by its station and its
  operator.
- **A rejection closes an attempt;** a fix is a fresh attempt.

## Tickets, attempts and tails

- **The ticket** is one document: the problem, its Want, and decisions about the problem. Any
  permissioned contributor edits it.
- **An attempt** is a station working the ticket. A station may attempt a ticket another is
  working, or one already in Review, in the permissioned context too. Each attempt has its own
  state: working, in review (a pull request), superseded, rejected. The ticket moves to WIP with
  its first attempt.
- **Primary and secondary:** permission decides whether an attempt can be primary (shown first,
  its review the one expected). A contributor's claim is primary; an unpermissioned station's
  attempt is always secondary.
- **A tail** is an attempt's own markdown, after the ticket: blockers, progress, questions, and
  answers about its solution, its branch or pull request. It is written by its station and by
  the person operating it, no one else: the operator answers the attempt's design questions
  there. An answer about the problem goes in the ticket.
- **Every tail is visible to every attempter,** so parallel work cross-pollinates: another
  attempt's questions, answers, progress and branch.
- **Acceptance** of one attempt (its pull request merged) makes the ticket Done, appends the
  winner's tail to the ticket as its record, and supersedes the rest. Superseded tails stay
  readable.
- **Rejection** closes the attempt: its tail read-only, its branch kept, the maintainer's reason
  recorded beside the tail, not in it. A fix is a fresh attempt from the ticket, with a new tail
  and branch, which may link the rejected tail as history. Tails are keyed by attempt, since a
  station may attempt again.

On the git board this is: `tickets/<slug>.md` the ticket, `tickets/<slug>/<station>-<n>.md` each
tail, a claim per attempt, `claim.mjs attempt <slug>` to join a held ticket (ticket
`a-ticket-takes-several-attempts`).

## Coordination among peers

The board's moves split by what they need:

- **Moves that commute** (filing, a ticket's text, a tail's entries): per-document signed
  append-only edits, merged with no coordination.
- **The column order:** the maintainer's signed document, last writer wins.
- **One-winner moves need no consensus.** Landing is GitHub's: a push to `main` that isn't a
  fast-forward is refused, its own compare-and-swap. A claim is optimistic: signed, stamped with
  a logical clock, broadcast; crossed claims of one ticket are settled by every node the same way
  (the earlier wins, ties by key), and the loser takes another or joins as a secondary attempt.
  The cost is a message's latency of duplicate work, as a refused push costs now.
- **Acceptance** comes in as a signed observation of GitHub's merge, by a key the project trusts.

## Identity and capabilities

- **A person's keys are GitHub's:** `GET /users/<user>/ssh_signing_keys`, else
  `github.com/<user>.keys`, public, cached by the hub and the nodes. A move is an SSH signature
  (`ssh-keygen -Y sign -n brevity-board`, git's SSH-signing format; agents and hardware keys
  work), ed25519 only at first. The namespace keeps a board signature from passing for a login
  or a commit.
- **A station has its own key,** delegated once by its operator's: who it acts for, in which
  project, with which capabilities, until when. An agent station gets less than its operator.
- **A project's root** is its maintainer's GitHub identity. Grants and revocations beyond what's
  detected are signed moves; a participants file in the repo (`.board/participants`, joined by
  a pull request) can carry them.
- **Capabilities are delegation chains** (UCAN- or biscuit-like), checked offline by every node.
- **GitHub is the root of name → key** for now. DIDs or CAM attestation can replace it without
  changing how moves are signed. Revocation: a key removed on GitHub, or a signed revoke.

### Participation, detected

GitHub can't be searched by key: a station names its user, and the key is checked against that
user's. The user's level is GitHub's own `author_association`, public on their issues, pull
requests and comments: `OWNER`/`MEMBER`/`COLLABORATOR` (write access or the org),
`CONTRIBUTOR` (a commit merged), `FIRST_TIME_CONTRIBUTOR` (a pull request open),
`FIRST_TIMER`/`NONE`. Onboarding gives the hub something to read it from (a comment on a join
issue, or the user's latest pull request). A merged-PR count from search, or the contributors
list, can back it.

| Level | Unlocks |
|---|---|
| Any GitHub key | a secondary attempt on any ticket; filing into a secondary inbox (follow-ups linked to their ticket, rate-limited, promoted or dropped by the maintainer) |
| `CONTRIBUTOR` (one merged pull request, i.e. an accepted attempt) | a primary attempt: a claim from Queued, ready to Review |
| `COLLABORATOR` / `MEMBER` / `OWNER` | refresh others' tickets in Review, land |

The order of Queued stays the maintainer's. Acceptance is the promotion: an unpermissioned
account's merged attempt makes it a contributor. → Review carries the pull request's URL,
checked open and the attempter's; → Done is the merge, seen by the hub.

How GitHub takes code sets the same tiers: pushing to the repo needs write access, while anyone
may fork a public repo and open a pull request from it. A contributor readies an attempt on their
fork; a collaborator also pushes to origin, refreshes others' branches (a fork's where the
contributor allows maintainer edits), and lands. CI on a fork's pull request runs with a
read-only token and no secrets, a first-timer's after a maintainer's approval.

## The hub on Durable Objects

- **The object gates; the nodes decide.** Connecting is challenge–response over the object's
  WebSocket: a nonce signed by the station key, its delegation chain shown. The object verifies
  with WebCrypto's Ed25519 (after parsing the SSHSIG envelope), keeps the result on the socket
  across hibernation, and relays only moves whose chain holds, rate-limited, with a timestamp or
  sequence against replay. Every node checks again before applying.
- **The key set is maintained in the object's SQLite:** grants, revocations and delegations
  arrive as signed moves; GitHub keys and participation are fetched and cached, refreshed on an
  alarm, a failed check, or a push webhook. A revocation applies at the next message, and the
  object can close the peer's sockets.
- **It holds no secret** for a public repo. Unauthenticated GitHub calls are 60 an hour per IP,
  and Workers share egress IPs: cache hard, or use a read-only fine-grained token (5,000 an
  hour). A private repo's collaborators need a GitHub App's token, a secret in the object.
- **Free plan** (late 2026): SQLite-backed objects, 5 GB stored, 100,000 requests a day with
  WebSocket messages counted, failing past the limit rather than billing. A board's traffic is
  far below it.

Alternatives weighed: Supabase (Postgres, Realtime; a free project pauses after a week idle),
NATS JetStream (KV compare-and-swap, streams, ed25519 account delegation; Synadia's free plan
has 10 connections), PocketBase/Turso (lighter, self-hosted; PocketHost has no free plan),
Firebase. Prior art, not hosts: Nostr (signed events over untrusted relays), Radicle (p2p git,
collaborative objects for issues), ATProto (DIDs, signed repos).

## Reasons

- **Nothing central has authority.** A hostile hub can censor or stall, not forge: every move is
  signed and every node checks its chain. Another hub can replay the signed log.
- **GitHub already decides what matters most.** Acceptance, landing and write access are its; the
  board reads them rather than restating them as rules a station is trusted to follow. Today the
  rule that only the user accepts is a sentence in `memory/`; detected or granted capabilities
  make it impossible to break.
- **Attempts make work non-exclusive.** An unpermissioned account can't hold a ticket hostage,
  and parallel work is visible and reusable.
- **Tails keep each solution's notes apart,** so one attempt's questions and decisions don't
  muddle another's, while staying readable to all.

## Open

- The claim rule's clock: Lamport, or hybrid logical (wall time bounded by causality).
- A ticket's column: its furthest attempt (leaning) or its primary's.
- Whether stations still want a landing lease, only to avoid racing each other's suite runs, as
  an optimistic claim-like move; GitHub's refusal is the guard either way.
- Whether a claim may be made over attempts in flight (leaning yes, showing them).
- When an idle attempt lapses, and how a card shows its secondary attempts (leaning: a count).
- An offline station acts on a stale board; its claim fails on reconnect, as a refused push does.

## A path

1. Attempts and tails on the git board (`a-ticket-takes-several-attempts`).
2. The board's storage behind one interface (`claim.mjs`, `review.mjs`, `land.mjs`,
   `refresh.mjs`, the bv model's `sync.bv`; `~/code/kulakanban` runs the same scripts).
3. A peer backend: signed moves among nodes, the hub a Durable Object, first used by this
   cluster's stations.
4. Capabilities from GitHub in place of the rules the scripts and `memory/` enforce.
5. Discovery, a second project, then outside contributors.
