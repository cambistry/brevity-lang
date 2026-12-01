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

## Decisions (2026-11-30)

- **A direct local call,** with no message sent, binds the calling scope's address, known
  statically (the table in `notes/from-names-the-sending-scope-2026-11-29.md`).
- **A lambda binds its own request's `from`:** a lambda has its own address, so a `{{ }}` hole
  read by a host gets the host's. Unlike `super`, which in a lambda is the enclosing function's.
- **A return type goes after the group:** `(x)(:from) : T { … }`.
