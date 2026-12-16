---
created: 2026-12-15
---
# Rust: a named reply of a service read doesn't build

```brevity
use Command

@named = {
  return program: Command.program
}
```

js and erlang reply `{ program: … }`. Rust doesn't build: the `as` check's bind
(`asraw1_r: String = { … self.await_response(&seq.to_string()) }`) takes the raw reply `Value`
where it needs the `String` (`E0308`). The positional `return Command.program` builds. `main` has
it (an `.mjs` actor of `Command`'s document standing in); found probing
`a-command-service-gives-a-program-its-command-line`, where `return :program` after
`use :program = Command` lowers to the same.

## Work

- The bind takes the reply's one value, converted to its type, as the positional reply does.
- Test: the named reply, and `return :program` from a destructure, runtime on every target.
