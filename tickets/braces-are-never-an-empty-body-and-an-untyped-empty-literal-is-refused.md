---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused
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

## Decisions

- **An empty block** (the user, 2026-12-26, during the work): `{}` as a block of statements whose
  value nothing uses compiles, with a warning (`An empty block '{}' does nothing`), as a
  placeholder: `if (cond) {} else {}`. Braces on their own are a statement, never a value:
  `x = if (cond) {}` is refused (`An empty block '{}' gives no value, and this 'if' is used as
  one`). Written into the note's "Braces".
- **Which blocks** (a default, to confirm): an `if`'s branch, a `repeat`'s block, a `catch`'s and a
  label's (`#a {}`). A function's body is none: `{}` there, or as a value (`x = {}`), stays
  refused (`Empty braces are no function's body and no value: an empty reply is '()', and an
  empty silent body is '...'`). An `over`'s or `sub`'s trailing block is a function, so the same.
- **Braces that are members, not a body, stay:** `*{}`, `actor {}`, `^ { }` (an actor's members) and
  `as { }` (a claimed shape with none).
- **A silent function's `()` is refused however written:** `-> ()`, `{ () }` and a lineal `()`,
  in the one place silence is settled (src/parser.js `settleSilentDecls`).
- **An untyped `[]` at rest** is one bound with no written type, or replied (a field, a
  function's value or last line) by a function with no declared reply, or one held in such a
  List or tuple literal (`[[]]`, `(a: [])`). An `if`'s branch is typed by where the `if` stands, so it isn't checked.

## Done

- `src/parser.js`: empty braces found by token (`emptyBracesIn`); a block parser takes them as an
  empty block (`takeEmptyBlock`, marked `emptyBlock`); any left are refused after the parse.
  Sources lexed apart within a parse (an element's attrs and children, a string's parts) are
  scanned too (`tokenizeApart`); an event handler of empty braces (`onclick={ }`, its source
  blank) is refused as a function's body.
  `-> ...` the empty silent body, on a declared function (refused on a replying one) and a lambda
  (the same node `-> .` makes). A silent function's `()` refused in `settleSilentDecls`.
- `src/empty_blocks.js`: warns of each empty block; refuses one in an `if` whose value is used.
- `src/empty_lists.js`: refuses an untyped `[]` at rest.
- `src/writer_body.js`: a `!` function whose whole body is `()` is empty, so `@go! = () -> ()` is
  `'@go!' never writes`.
- `src/codegen/javascript/expressions.js` `genTyBody`: the empty reply carries no `ty`, as on erlang
  and rust. JS sent `ty: {}` for `-> ()` on `main` (hidden by `objectContaining` in
  `void_return`); the front end already types it `()`, so this is JS encoding it, not deciding it.
- Every `{}` body in `__tests__` (js and `.md`), `USAGE.md` rewritten to `()` or `...`; the board's
  `if (ending) {} else if …` as `if (not ending) { … }`, and its `allAt` given its reply,
  `: List[Text]` (an early `return []`); untyped `[]` typed (`self`,
  `instance_subscriptions`, `clause_lists`). Duplicates that `{ }` → `()` made removed
  (`void_return`'s `inlineEmpty`, `callEmptyLambda`; `interface`'s `{ }` case).
- Tests: `front/functions/empty_bodies`, `front/core_types/empty_list`, `front/html/element`'s handler; runtime: `void_return`
  exact (no `objectContaining`), with an early `return ()`; `silent` with a local and a class
  `-> ...`.

- Filed `the-board-s-tests-hang-when-the-board-fails-to-build` (Exterminate): the board failing to
  build left `test:board` idle, holding the test lock.

### Probed

Compiled on js, erlang and rust, `main` (the main checkout) beside the branch; the three targets
agreed on every shape. "refused (parse)" is `main`'s `Expected IDENT` / `Unexpected token`.

| Shape | main | branch |
|---|---|---|
| `@f = () -> { }`, `(x Text) -> { }`, class fn, lambda `{ }` | ok | refused: empty braces |
| `@f = () -> ()`, `(x Text) -> ()`, lambda, class fn | ok | ok |
| `@n. = (msg: Text) -> {}`, `fire. = {}` | ok | refused: empty braces |
| `@n. = (msg: Text) -> ...`, `fire. = () -> ...`, local `tick.`, class `@f.` | refused (parse) | ok, run |
| `fn = () -> ...` (lambda), `sub n, (v) -> ...` | refused (parse) | ok (the `-> .` node) |
| `@f = () -> ...` | refused (parse) | refused: replies |
| silent `-> ()`, `{ () }`, lineal `()`, class `@f. = () -> ()` | ok | refused: silent |
| silent bare `return`, early `return` | ok | ok |
| `@go! = () -> ()` | refused: discarded value | refused: never writes |
| `x = {}` | ok | refused: empty braces |
| `*{}`, `A ^ *{}`, `^ { }` | ok | ok |
| `<div onclick={ }>` (front test, with the HTML document) | not probed | refused: empty braces |
| statement `if (c) {} else {}`, `else if … { }`, silent tail `if (c) {}` | ok | ok, warned |
| `repeat while c {}`, `catch #a {}` | ok | ok, warned |
| `x = if (c) {}`, `x Integer = if (c) {} else { 1 }`, tail `if (c) {} else { 2 }`, `return v: if …` | refused: no type | refused: empty block gives no value |
| early `return ()` then `return ()` | ok | ok, run (js no longer `ty: {}`) |
| `list = []`, `xs = [[]]`, file-level `list = []` | ok | refused: bound |
| `return v: []`, `@f = () -> []`, lambda `() -> []` | ok | refused: replied |
| `xs List[Integer] = []`, `*List[Integer] = []`, `g([])`, declared `: (v: List[Integer])`, `[] as List[Integer]`, `xs = [] as …`, `if` branch `[]` into a typed bind, lambda `() : List[Integer] -> []` | ok | ok |

Also: `[]` held in a tuple at rest (`return v: (a: [])`, `...p = (a: [], b: 1)`) refused; under a
declared reply, or `as`, ok. Not probed: none beyond the above.
