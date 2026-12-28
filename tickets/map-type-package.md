---
created: 2026-05-19
commit: https://github.com/cambistry/brevity-lang/commit/886d4f8277fc394d42d43db596861fe2399ee945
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

## Done

On `t/map-type-package`.

- **Front end:** `Map[K, V]` parsed and encoded (two params, a key of Text or Integer, a bare
  `Map` as `Map[Anything, Anything?]`); `{ k => v, … }`, `{}` and `Map()` (src/parser.js
  `mapLiteralAhead`, `parseMapLiteral`); its functions in src/map_methods.js, lowered to a
  `MapMethodExpr` (`m[k]` in src/type_namespaces.js); typed in src/type_infer.js and
  src/typing.js; checked in src/map_checks.js (a duplicate constant key, a literal's key, a
  function given no Map, a key of another type, a put's key), src/empty_lists.js (an untyped
  empty Map), src/composed_types.js (a literal or a put composed at rest), src/assignable.js and
  validate's `fits` (a Map slot), and validate's arg check (a Map literal arg against its param).
  `{}` is the empty Map, never a function's body.
- **js:** a native `Map` (src/codegen/javascript/runtime/map.js); the wire's walks, tags and
  reading in by `ty` (runtime/wire.js), arg fit (`_matchTypes`), `_bvTyOf`, `_bv_eq`.
- **Erlang:** `{bv_map, #{}}`, as a bare Erlang map is an object there; its functions, `bv_out_`,
  `bv_msg_tagged_`, `bv_text_map_`, `bv_unwire_reply`, `type_member_of`, `bv_ty_of`,
  `brevity_eq` (and `==` on Maps compiles to it).
- **Rust:** `Value::Map(BTreeMap<BvKey, Value>)`, `BvKey` an Integer or a Text; `to_wire`,
  `bv_tagged`, `bv_untagged`, `bv_tag_map`, `tag_fits`, `bv_ty_of`, `bv_eq`.
- **The browser:** `data:` is `Map[Text, Text]` (dom_documents.js), set by the runtime from the
  Map's pairs; a tuple there is refused.
- **A term's Map field** is written whole, its pairs as its field's type writes them (a List
  field of one is `[1]`, so a Map field of one is `[["x", 1]]`), Text escaped, and read back as a
  Map: js's `_bv_to_wire`, Erlang's `bv_wire_field_`, Rust's `bv_from_wire` (`bv_holds_map`).
- **Tests:** `__tests__/front/core_types/map.front.test.js` (25), the empty-bodies front test
  rewritten, `__tests__/core_types/map_methods.test.js` (10, every target),
  `__tests__/html/attributes.dom.test.js` (a page's `data:`) and `element.dom.test.js` (`data:`
  compiled, refused, and rendered off the wire); `__tests__/core_types/map_methods.md`.
- **The note** (notes/map-and-collection-literals-2026-12-26.md) records the one-entry wire
  form and the key order.

Decisions taken in building it:
- **One entry is its pair alone,** `re: ["a", 1], ty: ["%t", "Map", ["Text", "Integer"]]`: the
  note spells entries "as a List's elements are", and a List of one is its element. Bracketed,
  a Map of one as an op's arg is refused (`op_one_bracketed`).
- **Key order, for the user to confirm:** an Integer before a Text, Integers by value, Texts by
  their code points. Each target's native order gives it.
- **A Map's dot forms are a cell's,** as a List's and a Text's are: `c.size`, `c.put!(k, v)`; a
  value takes `Map.put(m, k, v)`. The ticket writes `m.put(k, v)` on a value; no built-in takes
  a dot call on a value here (`'xs.take(…)': a List[Integer] has no method 'take'`), and a Map's
  is refused alike (`isBuiltInValue`, src/validate.js).
- **`over` a Map is refused:** `'over' goes through a List, got Map[Text, Integer]`;
  `over(Map.keys(m))` goes through its keys.

Per-target copies: each runtime holds a Map's tag walk (one entry's tag, each entry's tags), its
reading off the wire and its equality, as each holds a List's; the key order is each target's
native order. No codegen decides a type: the scripts' allowlist is unchanged
(`scripts/codegen_reads.mjs`).

Filed: `list-is-not-defined-at-run-time`,
`a-declared-generic-reply-isn-t-judged-against-what-it-returns`,
`an-element-constructed-in-an-append-s-arg-fails-the-page-s-boot` (Exterminate, main's too).

### Probed

One script on each target, its replies compared (js, Erlang and Rust alike, every shape). On
`main` every shape is a parse error (`{ k => v }`: `Expected a line break or ';' after a
statement, got -> '=>'`; `Map[Text, Integer]`: `Expected RBRACKET, got COMMA`), so each was run.

| Shape | main (js/erl/rust) | branch js | branch erlang | branch rust |
|---|---|---|---|---|
| handler, bare literal `{ "x" => 1, "y" => 2 }` | parse error | `[["x",1],["y",2]]`, each entry's tags | same | same |
| named slot `(m: { "x" => 1 }, n: 2)` | parse error | `{m: ["x",1], n: 2}`, `m` one entry's tag | same | same |
| a function's whole value `make()` | parse error | `["made",1]` | same | same |
| file-level bind `fileMap = { … }` | parse error | `["f",6]` | same | same |
| typed name `m Map[Text, Integer] = …` | parse error | `["t",1]` | same | same |
| untyped bind `m = { "u" => 1 }`, `Map.size(m)` | parse error | `1` | same | same |
| guard `if (k == "a") { return {…} }` and tail | parse error | `["a",1]`, `["b",2]` | same | same |
| positional arg, two entries, read by `ty` | parse error | `Map.keys`: `["a","b"]` | same | same |
| named arg, one entry `{m: ["a",1]}` | parse error | `Map.values`: `1`, a List of one | same | same |
| lambda `(n Integer) -> { "k" => n }` in `List.map` | parse error | `[["k",1],["k",2]]`, a List of two Maps | same | same |
| a List of Maps literal | parse error | as above | same | same |
| nested `Map[Text, Map[Text, Integer]]` | parse error | `["o",["i",1]]` | same | same |
| a class's cell, `put!` then asked (the deferred path) | parse error | `[["q",9],["z",26]]` | same | same |
| a class's literal reply, asked | parse error | `["x",1]` | same | same |
| a Map of a List `{ "l" => [1, 2] }` | parse error | `["l",[1,2]]` | same | same |
| Integer keys, `Map.keys` sorted | parse error | `[1,2]` | same | same |
| `c["nope"]`, `c[k]` | parse error | `null` (`ty: "null"`), `1` | same | same |
| `div(data: { "role" => "main", "x" => "1 #<a>" })`, and one entry (browser) | `data: (role: "main")` set `data-role` | `data-role="main"`, `data-x="1 #<a>"`; one entry's `data-only` | n/a | n/a |
| `div(data: (role: "main"))` | compiles | refused | n/a | n/a |
| a value's dot call `m.put("a", 1)` | parse error | refused, as a List value's | refused | refused |
| `over(m)` | parse error | refused; `over(Map.keys(m))` compiles | same | same |
| a term's Map field, two entries, replied | parse error | `tags: {}` at first; fixed: `[["x",1],["y",2]]` | `[["x",1],["y",2]]` | same |
| a term arg's Map field read, `Map.keys(b.tags)` | parse error | `["p","q"]` | same | `error` at first; fixed: `["p","q"]` |
| a term arg echoed, one-entry field | parse error | `tags: {}` at first; fixed: `[["p",1]]` | `[["p",1]]` | `["p",1]` at first; fixed: `[["p",1]]` |
| a term's Map field with a `#<` Text key | parse error | `\\#<x`, escaped | unescaped at first; fixed | escaped |
| `$sub` to a public `@val *Map[…]` cell | parse error | its value, one entry's tag | same | same |
| `$set` to it | parse error | `unhandled`: no setter, as a `List[Integer]` cell has none (src/parser.js `publicCellAccessors`) | same | same |

Not probed: a Map through a test write (`__test`).

### Answered: the send-back of 2026-12-26

1. `mapLiteralAhead` (src/parser.js) stops at a name followed by a sigil type too: a `*` glued to
   a type or `(` (`g *() => (Integer)`, `n *Integer`), or an `&T`. A `*` set apart from what
   follows is a product and stays in a key (`{ a * b => "ab" }`, a front test in
   `map.front.test.js`).
2. `functions/writing_function_slots.test.js` gains a handler's block and a function's body, each
   opening with a `*() => (Integer)` cell, run on js, erlang, rust and browser (green). An `&`
   cell opening a block is refused on `main` alike (`got AMPERSAND_IDENT`), before any Map
   question: no note makes a local `&` cell a form, so it has no test here.
3. Rebased on `main` (b5b9e4e76); one conflict, the imports of src/codegen/erlang/expressions.js
   (`main`'s `typeTag`, the branch's `isMap`): both kept.

| the send-back's shape | `main` | branch before | branch now (js, erlang, rust) |
|---|---|---|---|
| `g *() => (Integer) = …` opening a handler's block | compiles | `Expected ',' between Map entries` | compiles, runs (7) |
| the same in a class's handler | compiles | the same error | compiles |
| the same in `(n Integer) -> { … }` | compiles | the same error | compiles, runs (40) |
| `{ a * b => "ab" }` | parse error | a Map | a Map[Integer, Text] |
| `r &Integer = c` opening a block | refused | refused | refused (as `main`) |

## Sent back from review (2026-12-26)

A regression. A block whose first statement binds a cell of a writing function type is taken for
a Map literal: `mapLiteralAhead` (src/parser.js) stops at a name then a type (`g! () =>`,
`n Integer`), but not at a name then a sigil, so it reaches the type's `=>`.

```brevity
c *Integer = 0
@go! = {
  g *() => (Integer) = () -> { c <- 1; return c }
  return g()
}
```

| | `main` | branch |
|---|---|---|
| the above, in a handler's block | compiles | `Expected ',' between Map entries, got EQUALS` |
| the same in a class's handler, and in `(n Integer) -> { … }` | compiles | the same error |
| `g! () => (Integer) = …` as a block's first line | compiles | compiles |

The suite has the shape only at file level (`functions/writing_function_slots.test.js`). An `&`
cell is likely hit alike (not checked).

1. In `mapLiteralAhead`, stop at a name followed by a type, whatever its sigil (`*`, `&`).
2. A runtime test beside `writing_function_slots`: a block whose first line binds a `*() => (T)`
   cell, and an `&` one.
3. Ready again with the full suite.

The user's to confirm, at readying or acceptance: dot forms on a cell only (`m.put(…)` on a
value refused, as a List's and a Text's are), and the key order (an Integer before a Text, Texts
by code point).
