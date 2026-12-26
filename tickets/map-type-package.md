---
created: 2026-05-19
depends_on: braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused, anything-excludes-null-and-anything-admits-it, a-collection-literal-of-mixed-elements-at-rest-needs-a-declared-type
---
# Map should be a built-in type, keyed by Text and Integer

notes/map-and-collection-literals-2026-12-26.md (the design, the user's, 2026-12-24 to
2026-12-26); notes/bracket-access-2026-11-30.md for `m[k]`. Blocks
`a-tuple-is-refused-as-a-slot-s-value` (the HTML document's `data:`).

Today: `Map` is a reserved type name (src/ast.js `BUILTIN_TYPE_NAMES`) and nothing more:
`m = Map()` is `'Map' is not defined`. The HTML document's `data:` is a run of named slots,
`optionalOf(intern([REST_RUN]))` (src/codegen/browser/dom_documents.js:71).

Want:
- **Built in, as List is** (not the library mechanism, `how-do-libraries-work-such-as-for-array-map`).
- **The type `Map[K, V]`,** two params always. `K` Text or Integer here: other keys are
  `a-map-keyed-by-any-value-by-its-canonical-encoding`'s and addresses
  `a-map-keyed-by-addresses-is-rebuilt-and-warned-of-where-it-leaves-its-actor`'s; another key
  type is refused, saying so.
- **The literal `{ k => v, … }`,** a Map when `=>` follows the first expression in braces. `{}`
  and `Map()` the empty Map, typed by a slot, a param, a declared reply or `as`, refused
  elsewhere. A literal is typed as a List literal is (`m = { "a" => 1 }` a `Map[Text, Integer]`;
  mixed entries need a declared type at rest). A duplicate constant key is a compile error.
- **A bare `*Map` cell** holds `Map[Anything, Anything?]` (here, any Text or Integer key).
- **Functions:** `m[k]` reads `V | null`; `Map.size`, `Map.keys`, `Map.values`, `Map.has?`,
  `Map.empty?`; `m.put(k, v)`, `m.remove(k)` return a new Map, `m.put!(k, v)`, `m.remove!(k)`
  write a `*Map`. `==` by content. Iterated sorted by key.
- **On the wire** its entries sorted by key, `ty` each entry's:
  `re: [["a", 1], ["b", true]], ty: ["%t", "Map", [["Text", "Integer"], ["Text", "Boolean"]]]`.
  Read back as a Map by its `ty`.
- **Each target's native map,** chosen once in the front end: JS `Map`, Rust `BTreeMap`, an Erlang
  map, keyed by the native string or integer.
- **The HTML document's `data:` a `Map[Text, Text]`:** `div(data: { "role" => "main" })` sets
  `data-role="main"`.
- **Tests:** `front` tests of the literal, its typing and each refusal; runtime tests on every
  target (`core_types`, beside `list_methods`) of each function, a Map replied and sent, and its
  `ty`; a `core_types/map_methods.md` as `list_methods.md` is; the dom test of `data:`.
