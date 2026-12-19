---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-service-read-in-a-short-circuit-operand-isn-t-its-value
---
# A service read given to a List function in a short-circuit's right operand isn't its value

Follow-up of `a-service-read-passed-to-a-list-function-isn-t-its-value`, which binds such a read
first (`src/as_check.js` `builtinReads`) wherever it surely runs: a statement, a file-level
line, an `if`'s condition, a lambda's value. The right operand of `and`/`or` may not run, so it
isn't bound there, and the List function gets the reply, not the value, as on `main`:

```brevity
use Command

@short = {
  b = List.size(Command.args) > 1 and List.size(Command.args) < 9
  return b
}
```

- **erlang:** `ex: error` (the bare `{bv_re, …}` reply).
- **rust:** builds; `List.size` over the reply is `1` (right here by chance).
- **js:** right.

An `if`'s branch value is the same case: `@n = () -> if (true) List.size(Command.args) else 0`
is `3` on erlang, and on rust `ex: as List[Text]: got List`. A `while` condition too (unprobed):
it runs repeatedly. The general fix is each target reading the reply as
the value where a List function takes it (the ticket's first diagnosis: `listOf` on js,
`usedValues`/`markFunctionValues` on erlang, rust's List functions taking a reply as a list of
one), not a hoist.

## Work

- The read is its value in each of those places, on every target.
- Tests: each, through opre, on js, erlang and rust.

## Done

On `t/a-service-read-in-a-short-circuit-operand-isn-t-its-value`, from `main` e3078268 (`a-service-read-passed-to-a-list-function-isn-t-its-value` landed).

- On `main` now, js and erlang take the read as its value in each place (an `and`'s and an
  `or`'s right operand, an `if`'s branch value, a `while` condition). Rust didn't: where it isn't
  bound first, the read is sent and waited on in place, and its reply (a list of one) reached the
  List function as it was: `List.size` was `1`, and an `if`'s branch bound it raw and refused it
  (`as List[Text]: got List`).
- Rust: a List function's arg that is such a read takes its reply's one value, as a bound read
  is; so does a branch's typed bind of one (`WAITED_REPLY`, src/codegen/rust/expressions.js).
- Tests, through opre, every target (`opre/command/command.test.js`, the `listed` fixture): an
  `and`'s and an `or`'s right operand, an `if`'s branch value, a `repeat while` condition.

### Probed

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `List.size(Command.args) > 1 and List.size(Command.args) < 9` (ticket) | `true`, all (rust by chance) | `true` |
| `… > 5 or List.size(Command.args) == 3` | `true` / `true` / `false` | `true` |
| `() -> if (true) List.size(Command.args) else 0` (ticket) | `3` / `3` / `ex: as List[Text]: got List` | `3` |
| `repeat while i < List.size(Command.args)` | `3` / `3` / `1` | `3` |
