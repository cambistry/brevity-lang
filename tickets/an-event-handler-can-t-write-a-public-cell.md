---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-event-handler-can-t-write-a-public-cell
---
# Fix: an event handler can't write a public cell, nor a handler's own function a file cell passed to it

Problem: with `@clicks *Integer = 0` at file level, `<button onclick={ @clicks <- @clicks + 1 }>` is refused at parse: "The left side of '<-' must be a cell" (`parseEventHandlerBody`). The bare name is refused too: "'clicks' isn't in scope — the published cell is '@clicks'".

Expect: an `on…` handler writes a public cell. A function body writes a public cell with `@log <- …` (`operators/actor_entries.test.js`), so a handler should too.

Found while writing root-readme-a-conception-of-the-language: a public counter on a page, readable and settable from outside, can't also be clicked.

## From `a-handler-s-own-function-can-t-write-a-file-cell-passed-to-it` (merged 2026-12-29)

_Fix: a handler's own function can't write a file cell passed to it_

Problem: a function declared inside a handler, given a file-level cell with `*name`, fails at run time on the js runner. The same function declared at file level works today, and so does one inside the handler given a cell declared in the handler (`param_capabilities.test.js`, `ref.test.js`).

```brevity
count *Integer = 0

@bump! = () -> {
  inc! = (target *Integer) -> { target <- target + 1 }
  inc!(*count)
}
```

`{ id: "1", op: "bump!" }` replies `{ ex: { "bump!": "error" } }`, and `count` stays 0.

Expect: `count` is 1, and the reply is `#<:>`.

Found while rewriting `docs/VALUES_AND_ACTORS.md`; the old example there (and in `LANGUAGE_OVERVIEW.md`) had this form. Checked on js only.

## Merged from

- `a-handler-s-own-function-can-t-write-a-file-cell-passed-to-it`

Each holds its own history. Title before the merge: _Fix: an event handler can't write a public cell_.

## Done (2026-12-30)

On `t/a-write-is-allowed-or-refused-alike-wherever-it-is` (e1e128237).

1. **A handler writes a public cell.** `@a <- v` is joined into one name by a token pass
   (src/parser.js `joinOwnCellWrites`) that a source lexed apart skipped: a handler's, a hole's,
   an interpolation's part, `parseSource`'s. Each is read as the file's tokens are (`lexApart`: the
   join, its written cells added to the file's, `self::class` folded). The handler's body had a
   statement loop of its own, taking only `name <- …` and skipping a `.`; it is parsed as a
   function's body (`parseBody`), which it becomes (`@page:@0`).
2. **A handler's own function given a file's cell** (merged ticket): a local function granted an
   entry took addresses, one granted a cell of the actor's own didn't, so `inc!(*count)` passed a
   local box that named nothing (js `positional: [count]`), failing on every target. Granted an own
   cell it takes addresses too (src/entry_grants.js `locals`, `ownCell`), as a file-level function
   does: each read a `$get`, each write a `$set`. A local ref granted keeps it in place.
3. Tests: `__tests__/html/onclick.dom.test.js` Q4 (dom: `@clicks` set from outside to 5, then
   clicked: 6); `__tests__/functions/local_function_given_a_cell.test.js`, every target;
   `__tests__/front/functions/local_function_grants.front.test.js` (the param holds the address;
   a local ref's stays in place), which fails without (2).

### Probed

| Shape | before (`main` 748ed2e87) | with it |
|---|---|---|
| `<div onclick={ @clicks <- @clicks + 1 }>` | "The left side of '<-' must be a cell" | a public cell's write, as `@bump!`'s body has it; dom: 5 → 6 |
| `<div onclick={ count <- count + 1 }>` | a write | the same (Q1–Q3 pass) |
| `inc! = (target *Integer) -> …`, `inc!(*count)` in `@bump!` | `ex: { 'bump!': 'error' }`, js / erlang / rust | `re: '#<:>'`, then `count` 1, every target |
| front 5997, js 5105 | | pass |
