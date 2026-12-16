# A name for Opre — 2026-12-16

Decided 2026-12-16: the name is **Plover** (see "Decision: Plover"). Nothing is renamed yet.
Pogo was the front-runner before it; the sections down to "Considered and set aside" record
that stage.

## Why rename

"Opre" is named for two message fields (`op`, `re`). It says how a message is built, not what
the protocol is for. The protocol is more central to the project than Brevity, and Brevity's
name states an opinion; this one should carry as much.

## What the protocol is, in rank order

1. Address (coordinate) translation: an actor addresses everything from its own perspective and
   the tree translates.
2. A small vocabulary of reserved op names (`$set`, `$as`, `$tap`, …).
3. Transactionality (not built across actors). This is the banner.
4. `ty`: every value carries its type.

Its purpose: coordinating one application across many peer actor instances, perhaps a massive
number. Clusters are the main use, not the only one. It is asynchronous throughout, and its
messages are meant to survive partition.

## What the name must do

- Serve as the packet identifier: `{ pogo: "0.2.0", op: … }`, as `cam` once did. So: short.
- Be memorable, and a word everyone already knows. Obscure animals and terms defeat the purpose.
- Help adoption across many language targets: neutral (nothing of Brevity in it), easy to
  suffix (`pogo-rs`, `pogo_ex`).
- Ideally the mascot is the name.

## Pogo

Four letters, known to everyone, playful, and it hops (a message hops from frame to frame).

Conflicts found (web search, 2026-12-16):

- No protocol or messaging project uses the name. No "Pogo protocol" in crypto.
- Nearest: Hex `pogo`, "a distributed supervisor for clustered Elixir applications" (~16k
  downloads, 87 stars). A library, on one of our targets.
- The bare package name is taken on every registry checked, each by something small or dead:
  npm (PogoScript, last release ~2015), crates.io (one 2020 release), PyPI (a honeypot-log
  utility), RubyGems (client for a defunct host, 2013), Hex (above).
- Outside software: "PoGo" is the nickname for Pokémon Go and dominates a bare web search; EA
  runs a Pogo games site; Pogo Technologies has a consumer rewards app. "Pogo protocol" and
  "Pogo messaging" search clean.
- Some Go programmers say "POGO" for "Plain Old Go Object". An idiom, not a product; a Go POGO
  has no protocol field, so the two can't be confused.

### Expansion

Written "Pogo", as a word. The expansion is backstory. Three forms, each for its own place:

- **Partitioned Ops Go On** (the lead): the claim as a motto. A partition, in space or in time,
  doesn't end an op.
- **Partition-Orthogonal Groupable Operation** (the precise form, for a spec): unaffected by
  partition; able to join a transaction; an op. "Groupable" is true of every op, where
  "Grouped" described only a chain, and it claims a capability, not a guarantee. It assumes any
  op can join a chain: unchecked.
- **Perfectly Ordinary General Operation** (the joke): false humility, in the line of YAML and
  GNU.

Why "Partitioned Ops Go On" holds (the user, 2026-12-16): an arriving message is an origin
path, an id and an operation payload with its type. The path is strictly reversible: a reply
swaps `to` and `fr` and keeps the `id`. Delay is no factor so long as the origin holds the
request's state, so the carrier can drop all the way down to sneakernet. Messages are meant to
survive physical and temporal partitioning.

Readings of the bare word, needing no acronym: "post and go" (`binding.post`, then the sender
goes on with its work: everything is async), and the stick itself, which bounces over things.

Other expansions considered:

- Async: Promise Of Guaranteed Outcome; Pending Operation, Guaranteed Outcome; Post Op, Get
  Outcome; Posted Op Goes Out; Posted Op Goes Outstanding ("outstanding" is the usual word for
  an unanswered request); Posted Op Gets Outcome.
- Identity: Posted Op Goes Once (a delivery promise the protocol doesn't make: `id` correlates
  a reply, and idempotency is the application's).
- The void, as a joke: Posted Off into Glorious Oblivion; Post Out, Godspeed, Over. It runs
  against the banner.
- Obstacles: Post Over Great Obstacles (overpromises); Post Over Garden-variety Obstacles.
- Partition, vernacular: Partition? Oh, Get Over it; Partition On, Game On.
- Partition, other O-words: Oblivious (disliked: it reads as clueless), Or-not, Obstinate,
  Outlasting, Overleaping.
- Perspective-Oriented …: accurate, since the addressing is perspective-relative.
- "Plain Old General Operation" was set aside: a message with a protocol and version field
  isn't "plain old" in the POJO sense.
- G-words: "Guaranteed" promises what isn't built across actors; "Guarded" collides with
  Brevity's guards; "Graph" is wrong for the addressing, which is a tree (the graph is the
  references actors hold); Generic, Gauged (written in the sender's frame) and Go/no-go pass.

No expansion carries addressing. A fixed descriptor beside the name can: "Pogo: transactional
actor messaging", as "Raft consensus" does for Raft.

## Considered and set aside

| Name | Why not |
|---|---|
| Hum ("Hop Unit Message") | Good key, weak brand: a common word that searches badly; `adiled/hum` has the name, a wire protocol and a hive metaphor; begs to become "HUMP". The reading "a unit-message that hops" is still a fair description of a chain. |
| Hop | Hop Protocol (Ethereum bridge), Polkadot HOP, HOPR, Apache Hop; a generic networking word. |
| Banyan | Banyan Software (holding company) owns the phrase; Banyan Security, Banyan VINES behind it. |
| Waggle | Argonne's Waggle sensor platform has a JSON "Waggle message"; npm name taken. |
| Rhizome | Three small p2p messaging projects already. |
| Reef | Reef Chain (blockchain), Apache REEF (cluster framework). |
| Parallax | Parallax by Gradient (p2p inference cluster), a Parallax blockchain, several startups. |
| Roo | Roo Code (kangaroo logo); `roo` taken on RubyGems, PyPI, crates.io. |
| Starfish | IOTA's Starfish consensus protocol; a "Starfish sync protocol" on PyPI. |
| Hermit | Cash App's Hermit, Hermit OS; the bare word means a loner. |
| Otter | Otter.ai and many others. |
| Frog | Frog Protocols (Wayland), Paradigm's Frog framework, JFrog. |
| Spring | The Spring Framework. |
| Hive, Swarm, Quorum, Fidelity | Taken (HiveMQ, Apache Hive; Docker and Ethereum Swarm; JPMorgan Quorum). |
| ATM, HTX, HCP | Asynchronous Transfer Mode; the HTX exchange; HashiCorp Cloud Platform. |
| HyperMessaging, HyperComm, Hypertransactional | Free, but "hyper" reads as marketing and "Comm" drops the banner. Hypertransactional is long. |
| Candor, Accord, Locality | Virtue words in Brevity's manner; none stuck. |
| CAM (Coordinate Actor Messaging) | The earlier name. Names the mechanism, not the purpose. |

Unchecked ideas that drew some interest: Fig, Kangaroo, Hummingbird (as Hum's mascot), Bound,
Boomerang (an op and its reply, asynchronous by nature), `coord:` as an address scheme word
(after DIDComm, which is named for its identifier).

The word "pogo" is of uncertain origin; the usual account is the first letters of Pohlig and
Gottschall, who patented the stick in Germany around 1920 (from memory, unverified).

## Decision: Plover

The protocol is named **Plover**: a word, not an acronym. The packet key is `plover`:
`{ plover: "0.2.0", op: … }`. It is the project's main outward brand, on a level with Brevity.
Its readers are programmers and AI implementing distributed and consensus systems.

Why:

- The bird. The Pacific golden plover breeds in western Alaska, winters in Hawaii and goes
  back: out, across an ocean, and home. An op and its reply, across a partition. (The nonstop
  flight and the return to the same territory each year are widely repeated; the sources found
  were light. *Hawaiʻi's Kōlea*, UH Press, would settle both.)
- PLOVER is a magic word in Colossal Cave Adventure, beside XYZZY and PLUGH: it moves the
  player between two rooms (from memory).
- The mascot is the name.
- It has an origin: the user's visit to Maui weeks before, and the plover's migration.

Why not Pogo: more memorable, and by that token more polluted and pollutable (Pokémon Go, a
games site). "Partitioned Ops Go On" can stay as a motto.

Against the two earlier names:

| | Plover | Opre | CAM |
|---|---|---|---|
| Says what it's for | By metaphor | No: two field names | Literally, and it names #1 |
| Memorable | Yes | Weak | Weak |
| Said aloud | Two pronunciations | Unclear | Clear |
| Owns its word | Shared (stenography) | Yes | No (camera, manufacturing, content-addressable memory) |
| Searchable | With a qualifier | Yes | No |

### Descriptor

Plover carries no literal meaning, so a descriptor stands beside it. Candidates:

- "Plover: coordinate actor messaging": CAM's expansion, kept. It names #1.
- "Plover: transactional actor messaging": the banner, once transactions exist across actors.
- "Plover: partition-resistant actor messaging": "resistant" claims resistance, not immunity
  (as "water-resistant"), where "Guaranteed" overpromised and "Oblivious" read as clueless.

### Expansion

None needed. If one is ever wanted: "Partition-Leaping Ops, Very Eventually Returned" (the
user's). Two caveats: a silent op doesn't return, and "very eventually" reads as slow. Others:
"Perspective-Local Ops, Vectored at Every Relay" (the only expansion for any name that carries
the addressing); "Partition-Lasting Ops: Valid Everywhere or Reverted" (atomicity; claims what
isn't built).

### Kōlea

The Hawaiian name of the same bird. Key `kolea`; the macron in prose only. Not decided: held in
reserve, or the name of a dialect of Plover, say the conventions that mediate cross-chain
operations. A kōlea is one species of plover, so the taxonomy fits, and other plovers (killdeer,
dotterel, lapwing) could name other dialects. One shape, after
`cam-naming-and-dialects-2026-05-15.md` (key names the protocol, value the dialect):
`{ plover: "kolea-1", op: … }`. If so, transactions themselves stay in core Plover, and Kōlea
holds what is specific to chains (finality, proofs, settlement), so the banner isn't optional.

Found (web search, 2026-12-16): no software project of the name. Kōlea is also Hawaiian for
Korea and Korean, a borrowing unrelated to the bird ("Kula Kōlea" is "Korean school"). A
proverb, "ʻAi no ke kōlea a momona hoʻi i Kahiki" (the plover eats until fat, then returns to
the land it came from), gives the word the sense "one who takes and leaves": a visitor
borrowing the name should tell the story knowingly. Polynesian navigators used the bird's
migrations for wayfinding. No source was found for the kōlea as a messenger.

Expansions, if wanted: "Keyed Ops, Locally Expressed Addresses"; "Keyed Ops Leap; Eventually
Answered". A silent op may carry no `id`, so "Keyed" isn't true of every op.

### Conflicts

Web search, 2026-12-16. Registries were searched, not queried one by one.

- Plover, the Open Steno Project's stenography engine: about 2,500 GitHub stars, volunteer-run,
  GPL, active. A different field; no reader will confuse the two. Its costs: Plover is the
  second software meaning of the word, not the first, for programmers who know the engine; an
  AI's prior for the word is stenography; and a well-liked volunteer project shares the name,
  so acknowledge it wherever the name's origin is told. It holds `plover` and the `plover-`
  prefix on PyPI, and "Plover protocol" finds its hardware docs today.
- A registered US mark: PLOVER, reg. 7592378, Plover Trip Pte. Ltd., December 2024, classes 9,
  38, 39, 42 (seen through aggregator sites only). Decided: not pursued. The project is open
  source and takes the risk of being asked to rename.
- Plover Bay Technologies: the Hong Kong-listed parent of Peplink (SD-WAN routers). Networking,
  but the products are sold as Peplink.
- A 2005 SourceForge "Plover", "a lightweight framework for integrating distributed systems":
  dormant.
- Bare `plover`: PyPI (the engine), Hex (an IMAP client), RubyGems (a small build tool); none
  seen on npm or crates.io.

### Also considered after Pogo

- PRAM, "Partition-Resistant Actor Messaging": gave the adjective. The word is taken three
  times in computing (parallel random access machine, parameter RAM, phase-change RAM).
- Billing it as a kind of JSON, as JSON-RPC does (its packets carry `"jsonrpc": "2.0"`):
  JSON-TX, JSON-OP, ActorJSON. Understood on sight, but it names the encoding, ties the name to
  JSON, and has no mascot. Usable as a descriptor: "transactional JSON for actors".
- Things that cross boundaries: Pigeon (the homing pigeon is the nearest fit; Flutter's
  `pigeon`), Salmon (an old "Salmon Protocol"), Cicada, Ghost, Mule, Dandelion, Echo.
- Other migrants: Tern (sounds as "turn"), Starling (a murmuration is the best picture of many
  peers acting as one; Twitter's retired queue), Puffin, Honu, Monarch.
- A synonym for "protocol" in O, for Pogo's last letter: Order ("General Order"); nothing
  better.

## Open

- Pronunciation: "pluh-ver" or "ploh-ver". Pick one and state it.
- The descriptor.
- Kōlea: a dialect, or in reserve.
- The host CLI: `plover run`, or a name of its own. "Opre" names both the wire format and the
  host today.
- The rename's reach: ~1,035 occurrences in 209 tracked files, `opre/`, `opre.json`,
  `.opre-build`, and `~/code/kulakanban`, which reaches `opre` by a relative path.
- Domains: unchecked.
