---
created: 2026-12-17
---
# An event handler can't write a public cell

With `@clicks *Integer = 0` at file level, `<button onclick={ @clicks <- @clicks + 1 }>` is refused at parse: "The left side of '<-' must be a cell" (`parseEventHandlerBody`). The bare name is refused too: "'clicks' isn't in scope — the published cell is '@clicks'". A function body writes a public cell with `@log <- …` (`operators/actor_entries.test.js`), so an `on…` handler should too.

Found while writing root-readme-a-conception-of-the-language: a public counter on a page, readable and settable from outside, can't also be clicked.
