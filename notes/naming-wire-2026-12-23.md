# The protocol's name: Wire — 2026-12-23

Decided with the user, 2026-12-23. Supersedes the name in `naming-opre-2026-12-16.md` (Plover);
that note's account of what the protocol is and what its name must do stands.

## The name

**Wire**: "Wire Is Routed Envelopes". A message is an envelope, an outside of `id`, `fr`, `to`
and `ty` and an inside of one tuple (`op`, `re` or `ex`), routed by its address
(`docs/Wire.md`).

- **Written:** title case, as a name: Wire. Never in all caps: `docs/Wire.md`, not `WIRE.md`. A
  code constant takes its code's case (`WIRE_TRACE_MAX`).
- **In identifiers and paths:** `wire` (`wire/`, `__tests__/wire/`, `.wire-build/`).
- **"The wire"** in prose has always meant what Plover named. It stays lowercase, and it names
  the protocol: `wireLabel`, `wire_json.js`, `runtime/wire.js` and "on the wire" keep their
  names.
- **The host's CLI and bin:** `wire`, as `go` or `deno` are their tools' (`wire build kanban/bv`,
  `wire run kanban/bv`). A default taken in chat; confirmed at review.
- **Brevity's relation:** Brevity is a tool for speaking Wire, not the protocol's owner. The
  name has nothing of Brevity in it, so another language's implementation can take it whole.

## Outside names weighed

Weighed in chat before deciding, none taken to rule the name out:

- Square's **Wire**, a Protocol Buffers library.
- **Wire** (Wire Swiss), a messenger; its protocols are named Proteus and MLS.
- **WireGuard**, a VPN protocol.
- **1-Wire**, a device bus.
- **OpenWire**, ActiveMQ's wire format.
- "The Wire Protocol", a teaching protocol of HPI's.

The `wire` package names on npm, crates.io, PyPI and Hex were found taken and dormant (in chat,
2026-12-23). That is recorded here so it's known before any SDK is published under the name.

## In the code

The rename is case-sensitive and leaves no `plover` but this note's subject, the 2026-12-16
note, and ticket slugs (identifiers: renaming one breaks the `depends_on` and list lines that
name it). Where `plover` → `wire` would land on a name that exists, the new name says what the
thing does:

- Each target's address helpers are `addr`: `_addr_split`, `_addr_quote` (js), `bv_addr_split_`
  (erlang), `bv_addr_split` (rust). `bv_wire_split_` and `bv_wire_split` are the payload
  splitters.
- A call's lowered message, its address and op, is the call node's `wireCall` field. `wire` is
  an address's own field, its text on the wire.
