---
created: 2026-12-19
after: a-port-constructor
assigned: Chriss-Mac-mini
---
# `port` should take an actor already made

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "Porting what's already made: `port!`", as respelled by `notes/port-takes-an-actor-2026-12-22.md`: `port(A)`, no bang (porting is wiring, not a write); its semantics unchanged.

Today: nothing of it is built.

Expect: a working actor or instance can be ported to the caller:

```brevity
A Svc = actor { … }      \ a working service

@claim = { port(A) }
```

```brevity
C = () -> *{ … }

@instance = {
  c = C()
  c.jzoojz
  port(c)
}

@instance2 = C()(.jzoojz) |> port
```

## Order

5 of 5 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-constructor` → `a-port-actor`).

- **Depends on** `a-port-constructor`: the same adapter, with `:A` as the prefix.
- **Blocks** nothing filed. `inter-actor-piping` is done when this lands.

## Work

Expect:

- `port(A)` takes an actor already made, a declared actor or an instance, and answers a port of it
  to the caller, its adopter. `port *{ … }` ports a literal (`a-port-constructor`). No bang:
  porting is wiring, not a data write (notes/port-takes-an-actor-2026-12-22.md).
- A binding given to `port` becomes unbound. Its type is the actor's own interface (`A Svc`); a
  bare `Actor` is refused.
- A read of an unbound binding is a compile error where the move is visible (a later read in the
  block, a closure that captured it before), and an error reply at run time otherwise (a handler
  reading `A` after `claim!`).
- A second `claim!` fails as such a read.
- The adapter's prefix is the actor's home address (`:A`, `:C:1`); its state carries over.
- At a turn boundary: calls already delivered finish, later ones from home are refused.
- An address handed out before the port is refused at the adapter, at run time.

Tests to write (opre, every target): both apps above, `instance` in both forms; a second `claim!`
failing; `A`'s state seen through the port; a read of `c` after `port(c)` and a closure capturing
`c`, each a compile error; a handler's read of `A` after `claim!` failing; an address of `c` that
`jzoojz` handed out refused; a call to `A` delivered before the port finishing.

## Blocked

On `a-port-constructor` (blocked on the tickets before it, 2026-12-19). Nothing is built.
