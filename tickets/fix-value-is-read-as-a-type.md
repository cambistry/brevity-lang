---
created: 2026-12-31
branch: t/fix-value-is-read-as-a-type
---
# Fix: `value` is read as a type

Found working `fix-a-coercion-s-interface-is-read-by-another-syntax-at-file-and-class-level` (2026-12-31), on
`main` too.

Problem: in type position every name is a type or an error, `'X' is not a type` (src/type_names.js), but
`value` gets past it.

```brevity
use S = "/s" as { get () -> (value) }      \ compiles; `(zork)` is refused: 'zork' is not a type
@go = (x value) -> { return 1 }            \ "No type for this value", the typer's fallback
```

Expect: `'value' is not a type` in both, as for any other name that isn't one; and what lets `value` through
found and asked what else it lets through.

Tests: a `front` test of both refusals.
