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
- **A value nothing types is a compile error** (2026-12-05, the user), on every target: the bind
  needs its type written. A param written with no type is an `Anything`, a lambda's as a
  function's. Bound as it is (`r = f(n)`, `f = (x) -> x`), it stays untyped, as any `Anything`
  does. Arithmetic on one has no type to know, nor has a call whose reply is such arithmetic and
  declares no type:

  ```brevity
  f = (x) -> x
  r = f(n) + 1          \ error: 'r' needs a type
  r Integer = f(n) + 1  \ fine
  ```

  Every bind left untyped once inference is done is refused, except the kinds kept untyped on
  purpose: an actor (a construction, a sub-service, a write's or a self reply), a function, an
  `Anything`, a List of anything. A type the compiler could know and doesn't is a gap to close,
  never a bind left silently untyped.
- **Where:** every body: a function's, a block's, a lambda's, a `sub` handler's.
- **A name's first bind only.** A rebind keeps the type the name has.
- **A data type only.** A built-in, a declared type, a List, a shape, a union. A value whose type
  is an actor (a class, a service's address), a function, `Anything` or a List of anything stays
  untyped: it has nothing to decode by.
- **A list's element** (`List.first`, `List.last`, `List.at`, `find`) is `T?`, and the bind takes
  it (`nullable-reads-2026-12-04.md`).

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


## A rebind is checked (2026-12-08)

A name's type is its first bind's: written, taken from its value (a call's reply included), or
its param's. A rebind's value is checked against it as a typed bind's is, on every target:
`a = 1` then `a = "x"` is refused, as is `a Text = "x"` written on the rebind. A tuple's rebind
takes a tuple of the same shape. A change of type needs a new name (the user, 2026-12-08).

A destructure is a bind like any other (the user, 2026-12-08): each name takes its value's type,
from a tuple written out or its slot of a call's reply, and a typed item is checked as its own
bind is. A destructure binding a name again is a rebind of it: `a = 1` then `a, b = "x", 2` is
refused.
