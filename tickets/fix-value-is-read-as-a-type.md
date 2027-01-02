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

## Done

Commit 4df44833b on `t/fix-value-is-read-as-a-type`.

- **Cause:** a param's, a reply's or a profile's slot holds its type in `type`, the field a node's kind is in. src/parser_types.js's encoding walk takes a node whose `type` is in `NODE_KINDS` for a node and encodes no type for it, so a slot typed by a name that spells a node's kind was never read as a type: `value` and the other lowercase kinds (`text`, `slot`, `dom`, `handler`, …) and every capitalised one (`Identifier`, `Lambda`, `Return`, …). Most then failed in the typer ("No type for this value"); `(x Return)` compiled.
- **Fix:** an entry of a list only slots are in (`params`, `returns`, `constructorParams`, `initParams`: `SLOT_LISTS`) has its `type` read as a type whatever it spells, so the name check refuses it as any other name, `'value' is not a type`. `Actor` and `Function`, types and node kinds both, are types there as before. `fields` and `pattern` also hold nodes (a type's `TypeField`s, a literal pattern), so they stay with the node-kind test; in the test sources no other node kind sits in a slot list.
- **Test:** `__tests__/front/syntax/type_names.front.test.js`: `value` as a param's type and in a document written here (the ticket's two), `Return` as a return type, `Lambda` in a class's profile.

### Probed

| Written | as a param's type | in a document's reply | as a return type |
|---|---|---|---|
| `value`, `text`, `slot`, `Identifier`, `Lambda`, `Return` | `'X' is not a type` | the same | the same |
| on `main` | "No type for this X" (`Return`: compiles) | compiles | not probed |
| `zork` | `'zork' is not a type`, as before | the same | the same |
| `Integer`; `(f Function, a Actor)` | compile | | |
| `K = (v value) -> *{ … }` | `'value' is not a type` | | |
| front, js in full, shuffled | 6052, 5136 passed | | |
