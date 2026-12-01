---
created: 2026-12-01
---
# An actor's entries should be public only: `[key]` and `#[key]` declarations are errors

## Decision (the user, 2026-12-01)

`notes/actor-entries-are-public-only-2026-12-01.md`. An actor declares entries with `@[key]` and
`set @[key]` only. Inside, the same data is reached through a cell or a named function ("just use
a variable"), so there's nothing to spell for reading a protected or private entry from inside.
This replaces the question this ticket was filed with (from
`a-subscript-works-inline-wherever-a-value-does`): how `self` reads its own `[key]` / `#[key]`.

Today (`design-bracket-access`, `fd066943`): an actor may declare `[key Text] = …` (protected)
and `#[key Text] = …` (private); from outside they answer `unhandled` at `:~[k]` and `:#[k]`
(`__tests__/operators/actor_entries.test.js`), and nothing inside can read them.

Want:

- `[key T] = …` and `#[key T] = …` in an actor are compile errors, naming `@[key]`: an actor's
  entry is public; for internal data, a cell or a named function. `set [key]` and `set #[key]`
  likewise.
- A type's `[key]` is unaffected (no sigils in a type's block).
- `actor_entries.test.js`: the protected and private declarations and the two wire tests go;
  compile-error tests take their place. `__tests__/operators/index.md` (lines 135–136) and the
  test file's header comment say entries are public.

Done when the errors are in, every target's tests pass, and nothing describes a protected or
private entry.
