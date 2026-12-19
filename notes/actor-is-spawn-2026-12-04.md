# `actor` is Brevity's spawn — 2026-12-04

A framing (the user, in discussion), not a rule change. It reads the existing forms; it decides
nothing new. Builds on `actor-literal-2026-11-17.md`, `a-constructor-is-a-function-returning-an-actor-2026-12-19.md` and
`a-file-actor-exists-from-its-first-message-2026-12-02.md`.

## The reading

`actor { … }` is an expression: evaluating it makes a new actor and gives its address. That is
spawn. `*` is the same operation, spelled short:

```brevity
C = (seed Integer) -> *{ … }
C = (seed Integer) -> actor { … }    // a function that spawns on each call
```

`*Point(1, 2)` and a `*Integer` cell spawn too, where the plain form makes a value. So "the `*`
sigil promotes a value to an actor" (`LANGUAGE_OVERVIEW.md`) and "evaluating `actor` spawns" are
one statement.

## Where it differs from Erlang's `spawn`

- **The body isn't the process.** `spawn(F)` runs `F` as the process, and its receive loop is the
  behaviour. An `actor` body runs once, to set the actor up; its handlers are the behaviour.
  Nearer `gen_server:start`, with `init` and the callbacks written inline.
- **The address is structural.** A spawned process gets a fresh, anonymous pid. An actor's address
  comes from where it is declared and what built it (`:~C:1`, `./parts/kit`, `c:[k]`), which is
  what lets grants and the wire name it.
- **A file actor is spawned on demand.** A file's `actor` declares an address; the actor comes
  into existence at its first message, or at a `use!`. `use` binds the name and spawns nothing;
  `use!` is the explicit spawn.
- **There is always a parent.** CAM's actors form a tree, so `actor` is nearer `spawn_link` under
  its context than a free-standing `spawn`.

## Open question

- Is a named singleton inside an actor (`@s = actor { … }`) spawned when the enclosing body
  reaches it, or at its first message, as a file actor is? No note settles it.
