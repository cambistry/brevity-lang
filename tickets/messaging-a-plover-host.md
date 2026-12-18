---
created: 2026-12-17
commit: ed503402
---
# Design: messaging a plover host

Concept --

Could it be exactly the same mechanism as is used internally to message file actors within the project?

Q: are JS, Erlang, and Rust file actors messaged in the same way currently? (I'm guessing not.)

Ideally, this is a OS-level convention that works across languages.

## Decision (2026-12-18)

A host is messaged by joining a context (Bluster), never by making itself addressable: apps
register with Bluster, which names them to each other; orchestration on one machine is the same
act. The connection to Bluster shares the message level with a host's connection to a child
(Plover JSON lines, translation at the edge) and differs at the connection level (lifetime,
partition, trust, supervision). Written up in `notes/messaging-a-host-is-joining-2026-12-18.md`.
