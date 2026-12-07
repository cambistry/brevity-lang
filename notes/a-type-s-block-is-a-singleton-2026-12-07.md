# A type's block is a singleton — 2026-12-07

Decided with the user (ticket `investigate-constants-and-at-in-a-type-s-block`). Supersedes, in
`type-namespaces-2026-11-25.md`, "It is a namespace, not an actor" (no `@`, no public/private
split, no `self`); in `type-namespaces-settled-2026-11-27.md`, that the block holds functions
only; and answers `type-patterns-2026-12-06.md`'s open "a word for a type's own name in its
functions". The rest of those notes stands: a type's values are plain data with no methods, and
its functions take the value as an ordinary param.

## The decision

A type's block is a regular singleton: an actor, with a real address, whose members follow the
rules of any actor's. It is not a floating set of definitions.

- **Visibility, as in any actor** (`private-names-lexical-2026-11-16.md`): `@name` is public,
  reached from outside as `T.name`; a bare `name` is protected; `#name` is private (lexical). A
  type has no subclasses, so protected reaches the block and what's in it: helpers a type's
  functions share stay bare.
- **Siblings by their bare names,** as an actor's functions call each other: `body(d)`, not
  `TicketFile.body(d)`.
- **Entries:** `@[k K] = …` and `set @[k K] = …`, as an actor's. A bare `[` is then always a
  destructure, in every block. A type's entry key takes any structure (an Object or tuple
  pattern), unlike an actor's, which is Text since it names the entry on the wire. Every key
  shape is also a list-destructure pattern, which is why entries need the `@`.
- **Constants are members:** `@limit = 10`, or protected, `limit = 10`.
- **Views:** `@body` and `set @body`.
- **`self` is the type.** In an expression `self(text)` builds a value of it, as `T(text)` does
  (and as `class(20)` builds the running class); in a param it is a type pattern that opens one;
  in a type slot it is the type, `(d self)`. It works where the name doesn't: a function shared
  by `extend`, a renamed type, later a generic one (`T[X]`). Inside a type's block nested in an
  actor, `self` is the type.
- **A lone type pattern param takes no parens:** `@body = self(t) -> …`, as a lone bare name
  takes none (`x -> …`). With other params, or a name for the whole, the parens stay:
  `(self(t), b Text)`, `(d self(t))`. A call followed by `->` is otherwise never valid, so the
  parser tells them apart by finding `->` after the matching `)`.

```brevity
type TicketFile(Text) {
  @front_matter = self(t) -> { … }
  set @front_matter = (d self, m TicketMeta) -> { … }
  @body = self(t) -> { … }
  set @body = (self(t), b Text) -> { … }
  @title = (d self) -> { … }
  set @title = (d self, t Text) -> { … }
  @ticket = (d self, slug Text) -> { … }
  heading = (body Text) -> { … }
  rejection = (body Text) -> { … }
  field = (head Text, key Text) -> { … }
  head = (m TicketMeta) -> { … }
}
```

## Why

- **One rule for every block.** A type's block reads as an actor's body does; the `@` that marks
  an actor's public members marks a type's.
- **It removes an ambiguity.** Once a type's block can bind values, `[r Integer, c Integer] = …`
  would be an entry or a destructure, told apart only by what follows `=`.
- **Helpers and constants belong with their type.** The block can keep what it doesn't offer.
- **`self` follows from it:** a singleton has a self, and for a type's block that is the type.
- In the board's two type blocks, the `@`s it adds (16 lines) are fewer than the type-name
  prefixes and spread lines it removes (13 `TicketFile.` prefixes, 5 `t Text = ...d` lines).

## Core namespaces

`Text`, `List` and the other core namespaces are the runtime's: their members count as `@`.
Nothing changes for their callers.

## Open

- **State:** cells and `!` writers in a type's block. A singleton could hold them, but a type's
  functions are called from anywhere (from another file, as a message to the declaring file), so
  a stateful type is a shared actor its callers queue on. Until decided, a type's block holds
  functions and constants, no cells and no writers.
