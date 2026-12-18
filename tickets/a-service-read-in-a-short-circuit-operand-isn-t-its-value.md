---
created: 2026-12-18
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

## Blocked

Waits on `a-service-read-passed-to-a-list-function-isn-t-its-value` landing (in Review,
2026-12-18): this ticket is its follow-up, and either extends its hoist (`builtinReads`,
src/as_check.js, on its branch only) or replaces it with the general fix the ticket names (each
target reading a reply as the value where a List function takes it). Worked on `main` before it
lands, it would duplicate or conflict with that branch.

Done: nothing; the worktree `.worktrees/a-service-read-in-a-short-circuit-operand-isn-t-its-value`
is on `main` 2bfac507, no commits. Next, once it lands: rebase onto `main`, probe the three
shapes (the short-circuit's right operand, an `if`'s branch value, a `while` condition) through
opre on js, erlang and rust, and choose hoist or general fix by what the landed code does.
