# An untyped bind takes its value's type — 2026-12-02

Extends `session-2026-11-06-bind-takes-callee-type.md` (an unannotated bind of a call takes the
callee's one return type), which stands.

## Rule

A local bound with no type takes its value's static type, and is then a typed bind of that type:
decoded and tagged as one with the type written. Whatever a typed bind does to its value, an
untyped one does too.

- **Which values:** a call's reply (own function, class method, service entry), a field of a
  value of known type (`c.slug`), what a List, Text, Blob, Math or Object function gives
  (`List.map`, `List.filter`, `List.sort`, `reduce`, `Text.size`).
- **Where:** every body: a function's, a block's, a lambda's, a `sub` handler's.
- **A name's first bind only.** A rebind keeps the type the name has.
- **A data type only.** A built-in, a declared type, a List, a shape, a union. A value whose type
  is an actor (a class, a service's address), a function, `Anything` or a List of anything stays
  untyped: it has nothing to decode by.
- **A list's element** (`List.first`, `List.last`, `List.at`) stays untyped: its inferred type is
  the element's, though an empty list gives `null`. `find`'s result is the element or `null`.

A bind's type can type more: a field read on it, a call on it. So typing repeats until nothing
changes.

## Open

- `List.first`, `List.last` and `List.at` are typed as the element, not the element or `null`.
  Typing them nullable is right, but code that adds to `List.first(xs)` would then need a guard.
