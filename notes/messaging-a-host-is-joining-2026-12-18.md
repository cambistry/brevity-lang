# Messaging a Plover host is joining a context — 2026-12-18

Answers the `messaging-a-plover-host` ticket. Decided with the user, 2026-12-17/18. Builds on
`stack-and-origin-2026-11-24.md` (a parent translates addresses), `opre-targets-2026-12-10.md` (how
each target's actor runs) and `board-host-2026-11-27.md` (the program sees only Plover messages).

## How a host reaches its actors

Every file actor has the same face (`create(binding)`, `receive(msg)`) and the host's one `route`
treats all alike: it resolves `to`, writes `fr` under the sender's file, and waits for an actor's
body to run before delivering. The carrier differs by target:

| target | how it's reached | framing |
|---|---|---|
| js | a call, in the host's process | objects (an Integer a BigInt, a List its cells) |
| erlang | one VM's stdin and stdout, the router's | `{"cmd":"msg","id":"a1","line":"<plover json>"}` |
| rust | a process's stdin and stdout, one per actor | Plover JSON lines (`src/codegen/wire_json.js`) |

The layout is a star: two erlang actors in one VM message each other through the host. The
router's envelope is a private multiplexing format, not Plover.

## Ports and addresses are two things

- **A port** has no name. It's held, and holding it is the right to use it. Its far end is fixed,
  so nothing resolves a `to` on it. It can be handed over: Spiel's `MessagePort`, sent by
  `transfer`, left the sender without it. A child's pipes are ports: the OS makes them at spawn
  and gives one end to the child, which can reach nothing else.
- **An address** is a name the tree resolves, with `fr` translated at each parent.
- **A parent makes ports addressable by naming them.** A child's address is the host's key for the
  pipes it holds (its file). The child doesn't know it: delivery strips the part of `to` the host
  resolved.
- **A root has no parent,** so nothing outside can address it. That isn't a defect.

## Decision: an address comes from joining

A host is messaged from outside by joining a context, never by making itself addressable. Two
apps that want to message each other each register with Bluster, which names them to each other.
The host opens no listening socket and gains no inbound path of its own.

- **Joining is deliberate and outbound.** The app dials, holds the port, and the context names it:
  the host-and-child shape, with the app in the child's place, choosing its parent. An app that
  joins nothing can't be reached.
- **Orchestration is the same act.** Scripting several apps on one machine (the sense
  "addressability" has here) is messaging through the context they joined, with the script a
  member too. Cross-device messaging differs only in how far the context's names reach.
- **One well-known endpoint per machine:** the local Bluster daemon, not one per app.

## The connection to Bluster beside the one to a child

**Alike at the message level.** Both carry Plover packets as JSON lines, and the host translates at
each edge alike: a `to` it can't resolve goes out (`leave`, `external` in `opre/host.mjs`), with
`fr` written under the sender; an arriving `to` is resolved as a child's reply is. An app can't
tell whether its outside is Bluster or a parent host. That is what's worth keeping: an app can
then be used as an actor inside another app, and one build runs under either.

**Different at the connection level,** because the relationships are:

| | to a child | to Bluster |
|---|---|---|
| lifetime | the parent starts it; it ends with its pipes | the app dials; neither owns the other; reconnects |
| partition | none | waited out and recovered from (the messages survive it) |
| trust | code the host built | other apps and machines: keys, signed payloads, identity |
| supervision | the host records its faults, owns its process | none |
| how many | one parent | an app may join more than one context |

Making them one kind of connection would load a child's pipes with reconnection and signing, or
strip those from Bluster's.

## Open

- **A port as a value** (the `inter-actor-piping` ticket: a constructor answering with a direct
  connection to the child, as Spiel's `CAM::Instance` did). Whether a port in a message stays
  opaque, a type of its own outside the tree (keeping confinement), or becomes an address the
  receiver's parent assigns (keeping one way of addressing). And which of Spiel's two properties
  is wanted: directness (a runtime's business) or confinement (a semantic).
- **Carrying a port between processes:** a socket path with a one-time token works in every
  language; passing the descriptor (`SCM_RIGHTS`) is Node's child IPC only, a crate in Rust, and
  unchecked in Erlang's `socket`.
- **The erlang router speaking Plover,** routing by `to` itself so erlang-to-erlang messages stay in
  the VM, in place of its `cmd` envelope.
- **How a host joins Bluster:** the shape of the join, the daemon's endpoint, and what a script
  that orchestrates may do with the apps it reaches (with
  `explore-bluster-nodes-addressing-each-other-across-networks`).
