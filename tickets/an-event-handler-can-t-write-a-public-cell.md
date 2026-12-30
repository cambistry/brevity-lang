---
created: 2026-12-17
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
