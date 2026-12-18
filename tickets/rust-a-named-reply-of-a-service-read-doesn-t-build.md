---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-named-reply-of-a-service-read-doesn-t-build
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

## Done

- The `as` check lowers `return program: Command.program` to an untyped bind of the read,
  `asraw1_r = Command.program()`, typed `Text` by its value. Rust's untyped bind of a known type
  bound the call's raw reply (a `Value`) to a `String`. A call on another actor bound untyped is
  generated as the typed bind is (`genRustTypedAssign`, as an `if` and a cell's read already
  were): the reply's one value, as its type (src/codegen/rust/statements.js).
- Tests: `__tests__/opre/command/command.test.js`, "a read replied as a named value is that
  value, typed", on js, erlang and rust: `return program: Command.program`, and
  `return :program` after `use :args, :program, :cwd = Command`.

### Probed

| Shape | `main` | branch |
|---|---|---|
| `return program: Command.program` | js, erlang `{ program: 'app' }`; rust no build | `{ program: 'app' }`, `{ program: 'Text' }`, all three |
| `return :program` (destructured) | js, erlang `{ program: 'bound' }`; rust no build | the same, all three |
| `p Text = Command.program`, `return Command.program` | build, all three | the same (the Command tests) |
