---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/733c59667e337cca4e6668b653f9650693feaa5b
---
# A subscribed function follows the cells of the functions it calls

Blocks `the-bv-board-s-columns-watch-only-the-tickets-they-show`: its Column is

```brevity
slugs = { Text.split(lines, "\n") |> List.from(@offset) |> List.take(@height) }
@rows = { map slugs, (slug) -> tickets["#{slug}.md"].title }
```

and a change to `@offset` doesn't republish `@rows`.

A function's subscribers are replayed when a cell it captures is set (`capturedRefs`,
`src/codegen/ref_captures.js`, used by all three targets). Only the function's own body is
looked at, so a call to another function of the actor brings none of that function's cells:

```brevity
@offset *Integer = 0
inner = { @offset * 2 }
@outer = { inner + 1 }     // subscribed: setting @offset publishes nothing
```

`subscribability-2026-11-23.md` rule 1 makes a call to a subscribable function a read of it,
transitively; `reactive-reads-2026-12-04.md`, "What is live is lexical", likewise.

## Fix

A function's captured cells are its own and those of each function of its actor it calls,
transitively (a param or local of the same name shadows). One change in `capturedRefs`'s
callers, all targets.
