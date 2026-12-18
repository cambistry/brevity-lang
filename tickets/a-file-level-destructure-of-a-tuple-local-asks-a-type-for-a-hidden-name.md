---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-file-level-destructure-of-a-tuple-local-asks-a-type-for-a-hidden-name
---
# A file-level destructure of a tuple local asks a type for a hidden name

At file level:

```brevity
p = (1, k: "a")
n, :k = p
```

fails to compile: `'k__body' needs a type: nothing gives its slot one. Write it: 'k__body T'` (`src/validate.js:2185`). `k__body` is an internal name the user never wrote. The same two lines inside a function body compile.

This is the Tuples example in `LANGUAGE_OVERVIEW.md`.

Expected: it compiles as it does in a body, or at least the error names what the user wrote (`k`).

Found in the correct-code-documentation pass.

## Done

- The cause: a file's name bound with no type written (`p = (1, k: "a")`) is a cell declared
  `Anything`, left for inference, which types only actors (src/validate.js
  `typeFileActorBindings`). A destructure of it at file level runs in a private function per name
  (src/parser.js `lowerBodyDestructures`), where `p` is read as that cell: `Anything`, so no slot
  had a type. In a body, `p` is its value's type, the tuple's shape.
- src/typing.js: such a cell, bound once as the actor is made, is typed by its value, as a body's
  local is (`cellValue`). `p` is `(Integer, k: Text)`, `n` and `k` their slots'.
- A destructure at an actor's level keeps each item's written name (`shownName`), and the slot
  messages name it: "'b' needs a type…", not "'b__body'".
- Tests: `destructure/file_level.test.js`, "a name holding a tuple, taken apart untyped, gives
  each its slot's type" (every target); `destructure/slot_types.test.js`, "at file level, named
  as written".

### Probed

js, erlang and rust, `main` (6810718d) beside the branch, one script of all the rows:

| Shape | `main` | branch |
|---|---|---|
| `p = (1, k: "a")`, `n, :k = p`, `return n, k` | refused: "'k__body' needs a type" | `[1, 'a']`, `['Integer', 'Text']`, all three |
| `q = (3, 4)`, `a, b = q`, `a + b` | refused: "'b__body' needs a type" | `7`, `Integer`, all three |
| `p` replied whole | (script refused) | `[1, { k: 'a' }]`, `['Integer', { k: 'Text' }]`, all three |
| `xs = [5, 6]`, `[x, y] = xs` | (script refused) | `11`, all three |
| `o = P(7, 8)`, `c, d = ...o` | (script refused) | `15`, all three |
| `o = P(7, 8)`, `c, d = o` | refused: "'o' is a P, not a tuple…" | the same |
| a class body's `t = (9, z: "w")`, `u, :z = t` | (script refused) | `[9, 'w']`, all three |
| `r = h(1)` (h replying `Anything`), `a, b = r` | refused: "'b__body' needs a type" | refused: "'b' needs a type" |
