# The stack and where it came from — 2026-11-24

## The stack, top to bottom
1. **Brevity** is the constrained app-definition language. It compiles to JS (plus a browser variant), Rust and Erlang.
2. **Plover** (formerly CAM) is a polyglot actor tree.
   - Messages are plain JSON.
   - Actors are sequential and don't know their own address; parents translate addresses on the way out.
   - Everything is async.
3. **Bluster** is the authenticated, content-addressed wire, and all that node-to-node Plover messaging needs.
   - Digests are JCS (RFC 8785) with BLAKE3; URIs are `bluster://`.
   - The hop-mutable `from`/`to` are kept apart from the signed payload.
   - Node bind is a rare three-step handshake; vertex bind is light.
   - **Binder** is not a layer of the stack. It is a sync application built on top of Bluster.
4. **Topology.**
   - A node is a daemon, and a security boundary.
   - A vertex is an addressable endpoint.
   - An edge is a symmetric record, `hash(sort(a, b))`.

## Trust types
- `Attestable` → `Signable`/`Cosignable` → `Signed`/`Cosigned`/`Ratified`.
- Boundary types (`Signed of X`) are state transitions: the type system and the trust system are one concern.
- An agent is a principal: it signs and is accountable.
- A vertex or a node is a process.
- A delegate is a bounded capability given by an agent to a vertex.

## Origin
Plover and Brevity grew out of work on blockchain cross-chain transactions, which has three consequences:
- Cross-actor transactions are a planned Plover protocol feature, not an add-on.
- The design doesn't assume a trusted coordinator across trust boundaries.
- MCP's lack of atomicity across tools is a key contrast.
