# An untyped bind takes its value's type — 2026-12-02

Extends `session-2026-11-06-bind-takes-callee-type.md` (an unannotated bind of a call takes the
callee's one return type), which stands.

## Rule

A local bound with no type takes its value's static type, and is then a typed bind of that type:
decoded and tagged as one with the type written. Whatever a typed bind does to its value, an
untyped one does too.

- **Which values:** a call's reply (own function, class method, service entry), a field of a
  value of known type (`c.slug`), what a List, Text, Blob, Math or Object function gives
  (`List.map`, `List.filter`, `List.sort`, `reduce`, `Text.size`), and arithmetic on values of
  known types (`r = a + d`).
- **A destructure's names** of an own function's reply of one shape (`a, :d = pair(n)`) take
  its slots' types, each checked as it's bound.
- **A value nothing types** (arithmetic on a lambda's reply) is bound untyped, on every target.
- **Where:** every body: a function's, a block's, a lambda's, a `sub` handler's.
- **A name's first bind only.** A rebind keeps the type the name has.
- **A data type only.** A built-in, a declared type, a List, a shape, a union. A value whose type
  is an actor (a class, a service's address), a function, `Anything` or a List of anything stays
  untyped: it has nothing to decode by.
- **A list's element** (`List.first`, `List.last`, `List.at`) stays untyped: its inferred type is
  the element's, though an empty list gives `null`. `find`'s result is the element or `null`.

A bind's type can type more: a field read on it, a call on it. So typing repeats until nothing
changes.

## A call whose reply type is known (2026-12-03, the user: option A)

An untyped bind of a call whose reply type is known takes that type, with the check a typed bind
has: `s = b.one()` is `s Integer = b.one()`, and a reply that doesn't fit fails at the bind.
- **An instance of a class of the file** (`b.one()`, `b.make()`): its function's one reply type,
  an element's included (`Scene:node`).
- **A dependency's call** (`Svc.run(x)`, or `config.read()` with `config` a File, a view of one
  `File[Lines]` too): its document's reply types. A destructure takes them item by item
  (`text, version = config.read()`: `Text | null` each), and a destructure of the actor's names
  (`:path = config`) each name's function's one reply.
- A call whose reply type isn't known, or a document reply of several shapes, leaves the bind
  untyped. A reply of a name a document gives no type is refused: annotate it.

A reply of such a name carries the type as its `ty`.

## Open

- `List.first`, `List.last` and `List.at` are typed as the element, not the element or `null`.
  Typing them nullable is right, but code that adds to `List.first(xs)` would then need a guard.
