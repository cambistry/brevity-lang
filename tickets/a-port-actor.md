---
created: 2026-12-19
---
# Porting an actor with `port!`

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "Porting an actor later: `port!`".

```brevity
A Svc | null = actor { … }      \\ a working service

@claim! = { port!(A) }
```

## Order

5 of 5 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-constructor` → `a-port-actor`).

- **Depends on** `a-port-constructor`: the same adapter, with `:A` as the prefix.
- **Blocks** nothing filed. `inter-actor-piping` is done when this lands.

## Work

- `port!(A)` answers a port of `A` to the caller, its adopter, and sets `A` to `null`.
  `port!(null)` answers `null`; `claim!` replies the port or `null`.
- `A`'s binding is its own interface type, nullable; a bare `Actor` is refused (the port's
  service doc needs the interface). How that type is written is part of this ticket.
- The adapter maps `:A:…` ↔ `:…`; `A`'s state carries over.
- At a turn boundary: calls already delivered to `A` finish, later ones from home are refused.
- An address of `A` handed out before the port is refused at the adapter, at run time.

Test (opre, every target): the app above; a second `claim!` answering `null`; `A`'s state seen
through the port; a local use of `A` after the port reading `null`; a closure's earlier `A`
address refused; a call to `A` delivered before the port finishing.
