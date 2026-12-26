---
created: 2026-12-26
---
# Braces should never be an empty body, and an untyped empty literal should be refused

notes/map-and-collection-literals-2026-12-26.md, "Braces" and "How a collection literal is
typed". Frees `{}` for the Map (`map-type-package`, which depends on this).

Today: `{}` (or braces holding only whitespace and comments) is an empty body: `() -> { }`
replies the empty tuple, as `() -> ()` does (`__tests__/functions/void_return.test.js`);
`@notify. = (msg: Text) -> {}` and `fire. = {}` are silent functions doing nothing
(`__tests__/functions/silent.md`). `@notify. = (msg: Text) -> ()` compiles too. `return v: []`
compiles with no element type.

Want:
- Braces with nothing in them but whitespace and comments are never a body. Until the Map is
  built they are refused wherever they stand; the error says an empty reply is `()` and an empty
  silent body is `...`.
- An empty silent body is `-> ...`: `(msg: Text) -> ...`, `fire. = () -> ...`. It parses today as a
  spread missing its name (`Expected IDENT`).
- A silent function's `-> ()` is refused: `()` is an empty reply, and a silent function gives none.
- `@go! = () -> ()` is refused as writing nothing (`'@go!' never writes, so it shouldn't be named
  with '!'`), not as a discarded final value.
- An empty `[]` with nothing to type it (a typed slot, a param, a declared reply, `as`) is refused:
  `list = []`, `return v: []`. `xs List[Integer] = []`, `f([])` into a typed param and
  `[] as List[Integer]` stay.
- Every `{}` body on `main` (tests, `.md` docs, `kanban/bv`, examples) rewritten to `()` or `...`
  by its function's kind; every untyped `[]` given its type.
- `front` tests of each refusal and each form that stays; the runtime tests of empty bodies
  (`void_return`, `silent`) on every target with the new spellings.
