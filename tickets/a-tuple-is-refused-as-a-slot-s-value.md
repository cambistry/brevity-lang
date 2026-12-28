---
created: 2026-12-24
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-tuple-is-refused-as-a-slot-s-value
---
# A tuple is refused as a slot's value

notes/tuples-don-t-nest-2026-12-24.md. From the review of `the-lowered-tree-carries-each-slot-s-wire-tag`,
which depends on it.

A tuple's slot holds one value, never a tuple: a tuple written as a slot's value, positional or
named, or a name holding one, is a compile error, wherever a tuple is written (a reply, a call's
args, an `op`'s, a cell's set, a structuring):

```brevity
return (a: 3), 1
return 1, (a: 3)
return [1, 2], (a: 3)
return v: (a: 1, b: "x")
f(x: (head: 1, tail: 2))
...t = two()
return v: t
```

Only a tuple of one positional slot unpacks to its value: `((1), a: (3))` is `(1, a: 3)`.

## Want

- The refusal in the front end, one rule where a tuple is structured; its error names the slot.
- `front` tests: each form above refused; `(x)` unpacked; what stays (a whole reply, `f(t)`,
  `return ...t, z: 3`, a destructure, `h = (&f, &g)`, a term's value in a slot) compiling.
- Tests on `main` that write a tuple in a slot (`tuple_wire_tag`, `tuple_spread`, `object_names`,
  `structure`, the reply-shape rows, …) made refusals or rewritten without the nesting.
- Superseded by this and to close with it (the user's call): `a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed`
  (refused now, not tagged); `a-tuple-written-out-of-several-values-bound-to-a-bind-of-one-is-refused`
  covers `x Anything = ((a: 1), 2)`, refused here as a nesting.

## Done

- `refuseTupleSlots` (src/validate.js), run once every value is typed, before a tuple standing as
  an arg is spread (`spreadTupleArgs`): each slot of a structuring (a reply's fields, a tuple
  written out, a call's args, an op's, a type's construction) is refused when its value is a
  tuple written or a name of a tuple's type (a union with one included, `(k, b: "x") | null`). A
  sole positional field or arg is the whole, not a slot. The error names the slot:
  `Slot 'v' holds a tuple, (a: Integer, b: Text): a tuple's slot holds one value, never a tuple`.
- Not tuples here: an overload's tuple of functions (`(&f, &g)`, the empty `()`), a function's
  value; a name bound untyped to a call (`r = f()`), refused where it's bound by what the call
  replies.
- `(x)` unpacks to `x` in the parser already: `((1), a: (3))` is `(1, a: 3)`; `((1, 2))` is `(1, 2)`.
- Tests: `__tests__/front/core_types/tuple_slots.test.js` (each form refused, `(x)` unpacked, what
  stays compiling). Rewritten without nesting: `core_types/tuple_spread` (each built tuple replied
  whole), `core_types/tuple_wire_tag` (a tuple's tag replied whole), `front/bind`,
  `front/core_types/tuple_held`, `front/functions/rest_param`, `compile/generated_names`. Dropped,
  their forms now refusals: `functions/return_object`'s `return r, 7`; `core_types/object_names`'s
  tuple in a field; `front/destructure/named_returns`'s `return r, 7`; `values/values_describe_themselves`'s
  tuples given through a named `Anything` arg (`idN(x: (head: 1, tail: 2))`, `b.keepN!(x: (a: 1, …))`).
- Open, not decided by the note: a tuple held as `Anything` (`x Anything = o`, `o` a tuple) is no
  tuple statically, so a slot of it isn't refused. Whether a typed bind of one value takes a tuple at
  all is `a-tuple-written-out-of-several-values-bound-to-a-bind-of-one-is-refused`'s.
- Superseded, the user's call to close: `a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed`,
  `a-tuple-written-out-of-several-values-bound-to-a-bind-of-one-is-refused` (its nested case).

### Probed

Compile, front end only (a refusal; no shape goes from an error to compiling), `main` | branch.

| Shape (a tuple in a slot) | main | branch |
|---|---|---|
| handler reply, positional / named / beside a List | compiles | refused |
| class's function reply | compiles | refused |
| lambda, braced and expression | compiles | refused |
| guard's reply, an `if` tail's branch | compiles | refused |
| file's body hold `...p = (1, (a: 2))` | compiles | refused |
| class's body hold | compiles | refused |
| a call's named arg, a held tuple beside a named arg | compiles | refused |
| an op's arg (`Sink.take(1, (k, b: "x"))`), a service's named arg | compiles | refused |
| a type's construction `Point(x: (1, 2), …)` | compiles | refused |
| a name holding a tuple, and a tuple `\| null`, in a named slot; `:t` | compiles | refused |
| `x Anything = ((a: 1), 2)` | compiles | refused |
| stays: whole reply, `f(t)`, `f((1, k: "a"))`, `...t, z: 3`, destructure, `(&g, &p)`, a term's value, `[1, 2], a: 3` | compiles | compiles |

Not probed: a tuple through `Anything` (open, above); runtime, as nothing newly compiles.

## Decision (the user, 2026-12-26)

The HTML document's `data:` (`div(data: (role: "main"))`, refused here as a tuple in a slot) takes
a `Map[Text, Text]`: `div(data: { "role" => "main" })` (notes/map-and-collection-literals-2026-12-26.md).
The Map is built first (`map-type-package`, which this depends on). Then, on this branch: the dom
test (`__tests__/html/element.dom.test.js`) written with the Map, the document's `data` entry
(src/codegen/browser/dom_documents.js:71) a `Map[Text, Text]` if the Map ticket hasn't made it
one, and readying again. Everything else here is done, the rest of the suite green.

Both made by `map-type-package` (886d4f827): the dom test writes `div(data: { "role" => "main" })`
and refuses `div(data: (role: "main"))`; the document's `data` is `optionalOf(mapOf('Text', 'Text'))`.
The branch is rebased onto them, with nothing more of its own.
