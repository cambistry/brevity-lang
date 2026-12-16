# A name for Opre — 2026-12-16

Open. No decision. The front-runner is **Pogo**, expanded as "Perfectly Ordinary General
Operation". Nothing is renamed.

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
number. Clusters are the main use, not the only one.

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

Written "Pogo", as a word. The expansion is backstory.

- **Perfectly Ordinary General Operation** (preferred): false humility, in the line of YAML and
  GNU. It claims nothing a single op doesn't have.
- "Plain Old General Operation" was set aside: a message with a protocol and version field
  isn't "plain old" in the POJO sense.
- A G-word must be true of every op, not only a chain: "Grouped" fails. Candidates that pass:
  Generic, Gauged (written in the sender's frame), Guaranteed, Go/no-go. "Guarded" collides
  with Brevity's guards. "Graph" is wrong for the addressing, which is a tree; the graph is the
  references actors hold.
- "Perspective" is an accurate P: the addressing is perspective-relative.

The expansion carries neither addressing nor transactions. A fixed descriptor beside the name
must: "Pogo: transactional actor messaging", as "Raft consensus" does for Raft.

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
`coord:` as an address scheme word (after DIDComm, which is named for its identifier).

## Open

- Is Pogo the name? If so, the tagline.
- Does the host CLI (`opre run`) take the same name, or a plain one of its own? "Opre" names
  both the wire format and the host today.
- A mascot. Pogo has no animal; a pogo stick is an object.
- The rename's reach: ~1,035 occurrences in 209 tracked files, `opre/`, `opre.json`,
  `.opre-build`, and `~/code/kulakanban`, which reaches `opre` by a relative path.
- A proper trademark look at Pogo Technologies and EA before anything public.
