---
created: 2026-12-19
---
# Fix: a service read given to `List.map` in a short-circuit's right operand isn't its value

Follow-up of `a-service-read-in-a-short-circuit-operand-isn-t-its-value` (accepted 2026-12-19, at
d586b6bd). That branch makes the read its value on rust where it's given straight to a List
function (`WAITED_REPLY`, src/codegen/rust/expressions.js: a match on the generated code).

Problem: given to `List.map` inside another List function, in an `or`'s right operand, it still
fails on every target, `main` (e3078268) and that branch alike:

```brevity
use Command

@nested = {
  b = false or List.size(List.map(Command.args, (a Text) -> Text.size(a))) == 3
  return b
}
```

Through opre, args `['--print', 'active', 'a\b']`: js and erlang `ex: error`; rust
`ex: "as Text: got List"`. On js the same expression is right as a `return`, bound first
(`n = …`, then `false or n == 3`) and in an `if`'s branch value: the short-circuit's operand is
the fault.

Problem: beside it, erlang only (on `main` too), an instance's call in the same place:

```brevity
K = *{
  @xs = { return [1, 2, 3] }
}
k = K()
@inst = {
  b = false or List.size(k.xs()) == 3
  return b
}
```

erlang `ex: error`; js and rust `true`.

## Expect

- `nested` and `inst` reply `true` on every target, through opre, with a test each.

Decide (the user's call, reviewing the parent): whether rust's `WAITED_REPLY` (a regex over
generated code) stays, or the read is known from the tree.

## Closed (2026-12-29)

Merged into `a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch`.
