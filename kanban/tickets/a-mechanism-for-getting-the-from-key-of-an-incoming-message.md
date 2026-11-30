---
created: 2026-11-29
---
# A mechanism for getting the 'from' key of an incoming message

## Decision

Design in `notes/receiving-from-2026-11-30.md`.

A second paren group after the params binds fields of the incoming message:

```brevity
@make = (kind Text)(:from) { … }
@make = (kind Text)(from: f) { … }
Box = *(value Integer)(:from) { … }
```

- Only `from` for now. Any other key is a compile error. `(msg)` (the whole message) is reserved
  for later.
- Not part of the signature: service docs, arity and overloads ignore the group.
- `from` is Text, the address as received.

## Settle before code

- `from` in a direct local call (presumably the calling scope, statically).
- A lambda's own `from` against its enclosing function's.
- Ordering with a return type: `(x)(:from) : T`.
