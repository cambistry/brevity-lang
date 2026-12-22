# `port` takes an actor, and porting what's made is `port(A)` — 2026-12-22

Decided with the user, 2026-12-22. Supersedes, in `addresses-are-rooted-at-the-file-2026-12-19.md`,
"`port` is a reserved word" (an expression that makes what it ports) and the spelling `port!` in
"Porting what's already made: `port!`"; and in
`a-constructor-is-a-function-returning-an-actor-2026-12-19.md`, "`port { … }` is the same kind of
expression". Everything else in 12-19's "A port is a boundary" and "Porting what's already made"
stands: a move works as `port!` did.

## Decision

- **`port` takes an actor:** `port *{ … }` ports the actor literal; `port(A)` ports one already
  made, a declared actor or an instance.

  ```brevity
  @Worker = (name Text) -> port *{
    @run = (report (Text) -> ()) -> {
      report(name + " is done")
    }
  }

  @claim = { port(A) }
  @instance = C()(.jzoojz) |> port
  ```

- **No bang.** `!` marks a data write; porting is wiring, an orthogonal concern, so a bang on it is
  ceremony. `port!` is not a form.
- **`port(A)` is what `port!(A)` was** (12-19): the binding given to it becomes unbound, never
  `null`, its type the actor's own interface; a read of it fails, at compile time where the move is
  visible and at run time otherwise; a second claim fails; it takes effect at a turn boundary, and
  later calls from home are refused; addresses handed out before it are refused at the adapter.
  Its state carries over. In practice, a reference after the `port` is a compile error.
- **12-21's "class blocks stay on the tree" stands** with the new spelling: `port` would sever a
  shared class from home as `port!` would have, so class-level delegation keeps `$extend` and `as`.

## Why

- **One meaning for `*` before a brace** (12-19): `port` doesn't make the actor, it ports one, so
  the `*` that makes it is written.
- **One verb, `port`,** for a literal and for an actor already made; the bang said nothing about
  data, so it goes.

## Open

- **A cell:** whether `port *Integer = 0` (12-19) stands, a cell going through `port` as an actor
  does, or a cell isn't portable.
