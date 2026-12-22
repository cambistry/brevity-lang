# An actor literal is a value anywhere an expression stands — 2026-12-22

Decided (the user), 2026-12-22. Makes concrete the "anywhere an expression stands" of
`a-constructor-is-a-function-returning-an-actor-2026-12-19.md`, which it builds on.

## Decision

```brevity
@go = (k Integer) -> {
  mk = (n Integer) -> *{ @get = { n + k } }    // a local function answering an actor
  a = *{ @get = { k } }                        // bound in a body
  use0(*{ @get = { k } })                      // an arg
  return mk(1).get() + a.get()
}
F = (n Integer) -> {
  start = n * 2
  return *{ @get = { start } }                 // returned
}
G = (b Boolean) -> { if (b) *{ @get = { 1 } } else *{ @get = { 2 } } }   // an if's branches
```

1. **An actor literal is a value anywhere an expression stands:** after `->`, as a body's value,
   returned, an arg, an `if`'s branch, bound in a body, a call's receiver (`*{ … }.get()`). Each
   evaluation makes a new actor, closing over the call's params and locals. Only a file-level
   `S = *{ … }` is a singleton, evaluated once.
2. **The literal is an actor, never a class:** nothing can call it to make another. Its type is
   its interface.
3. **A function answering a new actor is a class, wherever it's bound:** a local `mk`, `F`'s
   block body returning one, `G` returning one of two (its instance type the union of what its
   paths return, as `an-actor-is-an-addressed-tuple-2026-12-21.md` has a class's). The family
   checks (`k mk`) hold where the name is in scope. A constructor given as an arg has no name: no
   family check; its instances are checked by interface.
4. **A body's cell the literal reads is read live,** as a lambda's is: in
   `F = (n Integer) -> { c *Integer = n; a = *{ @get = { c } }; c <- 99; return a }`, `F(5).get()`
   is 99. The cell lives as long as the actor holding it. A write to it from inside the actor is
   a write (a function writing a cell not its own writes, 2026-12-21).

## Why

- **One meaning for `*{`:** an actor, wherever it's written. A constructor is a function that
  answers one, so a literal can't be confined to a constructor's tail.
- **A closure and an actor read their scope alike:** what the call binds, the actor made in it
  reads, as a lambda written there would.

## Open

- **A body's cell read live (4)** across actors: the cell must be reachable from the actor that
  holds it after the call returns, which is a question of how such a cell is addressed.
