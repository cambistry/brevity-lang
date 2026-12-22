# Plover: a one-slot tuple is its value — 2026-12-09

Decided with the user, 2026-12-09, except where marked open. Not implemented. Supersedes, in
`op-args-always-bracketed-2026-11-15.md`, "positional args already require brackets
(`[[100], "$set"]`, never `[100, "$set"]`)" and its table of what an `op` element's JSON type
means; that note's rule for named-only args stands. Companion:
`plover-untagged-scalars-2026-12-09.md`.

## The rule

A tuple of one positional value and no named part is that value, on the wire as in the language
(`(5)` is `5`, `tuple-is-a-form-2026-12-07.md`). `[<single value>]` as a tuple is invalid Plover.

| Tuple | Wire |
|---|---|
| nothing | `[]` (a reply), or no arg element (an op) |
| one positional | the value |
| two or more positionals | `[a, b]` |
| positionals and names | `[a, { k: v }]` |
| names only | `[{ k: v }]` |

```
op: [123, "$set"]  ty: ["Integer"]        \ was [[123], "$set"], [["Integer"]]
re: "result"       ty: "Text"             \ was ["result"], ["Text"]
re: null           ty: "null"             \ one null value; re: [] replies nothing
```

- **It holds wherever a tuple is written:** an op's args, a reply, a declared type's stored
  fields, a tuple inside a tuple.
- **A named part doesn't collapse.** `(k: 1)` is a tuple, so names-only stays `[{ k: v }]`, and an
  object as an `op` element stays free for a subop.
- **`ty` has its value's brackets.** In `op` it holds one entry per arg tuple, the tag itself for
  a lone arg. In `re` a lone value's is the tag alone.
- **A `re` that isn't a list is a reply** of one value.

## `ty` says what an array is

A lone value may itself travel as an array. Its tag says so; nothing keeps a bracket for it.

```
p = Point(1, 2); return p       re: [1, 2]          ty: ":Point"
return 1, 2                     re: [1, 2]          ty: ["Integer", "Integer"]
return [1, 2]                   re: [1, 2]          ty: ["%t", "List", ["Integer"]]
return [5]                      re: [5]             ty: ["%t", "List", ["Integer"]]
l = Lines("some\ntext")         re: "some\ntext"    ty: ":Lines"
l.meth()'s arg                  op: ["some\ntext", "meth"]  ty: [":Lines"]
```

- **A declared type of one positional field travels as that field's value,** its tag the type's.
- **A List is a datatype, never inferred from a tuple** (the user). A `ty` that is a plain list of
  tags is a tuple's: `re: [1, "a"], ty: ["Integer", "Text"]` is two values. So a List always
  carries the List form as its tag, a List in a union or `Anything` slot included; tagging one by
  its elements' tags alone goes.
- A one-element List is `[5]` with its List tag: what is invalid is a one-slot tuple in brackets.

## The same rule in source

`f((1, 2))` and `f(1, 2)` are one expression (the user): the inner tuple, alone in its parens,
is that position's whole content, as on the wire. Both are a call of arity 2. It is a rule of
syntax, not of overloading: an overload on arity 1 against arity 2 stands, and neither call is
arity 1.

## Reading an op

An op applies to the element before it: one value, or a tuple in brackets (the user). In a
single-step `op` the last element is the name, so `["one argument", "$new"]` reads without
ambiguity.

## Decided in building it

- **A mixed List's element tag** is the union of the types present:
  `["%t", "List", [["%or", "Integer", "Text"]]]`. An empty List's is `Anything`. A List tag holding
  a union fits a param when each member does.
- **Each runtime holds tuples as lists.** A message is collapsed at the edge it leaves by and
  bracketed at the edge it arrives by: a program's reader and writer, the browser host's routing,
  and the plover host for its services and `.mjs` actors, so an actor written in JS sees the
  bracketed form. Arriving, a lone tag in `ty` (a type, or a `%` form) marks one value; a
  bracketed one-slot tuple is refused: a request with `ex: { op: "bad_op" }`, a reply as malformed.
  An arg with no `ty` is bracketed by its value alone, a list taken for a tuple. `$as`'s type
  travels bare, as an op's name does.
- **`[]` is always the tuple of nothing.** A type of one positional field holding an empty List
  stays bracketed, `[[]]`, as does one with its named part, `[v, { k }]`.
- **A service document's signatures** (`re: ["Text"]` in `document`) are a schema, not a
  message, and keep their brackets.
- The browser host tags a reply with no tag holding a List as `List[Anything]`, so it isn't read
  as a tuple.

## Open

- **Chains** (`plover-op-chains-2026-11-15.md`, not implemented): an arg-less step written as a
  bare name beside a lone Text arg, `["$new", "x", "tweak!"]`. Left for when chains are built.
