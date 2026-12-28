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
- After the send-back: a slot is judged by each value it can be (an `if`'s branches, a `??`'s
  sides, parens): a call by its reply, through the one-value rule `checkTypedValues` had for
  reply fields and binds, hoisted to module scope as `severalValues`/`refuseSeveral` and shared
  (`'two()' replies Integer, Integer, k: Text, and this takes one value`); anything else by its
  type, a tuple or a union with one. A call replying one named value (`t.a()`, `v: Integer`) is
  that value, as before. `super`'s args are checked as any call's: its `SuperInit` marker
  (src/super_calls.js) keeps the call's args and line. Every refusal gives its line: the nearest
  line the walk met, and the parser's `super(…)`, `...x` read and Map literal take their token's
  line (they read a `tok.loc` tokens don't have).
- After the second send-back: a call that gives one value, a tuple it makes (`madeTuple`: a
  lambda `() -> (3, 4)`, a function replying a tuple it holds), is that tuple in a slot, refused
  by its reply's type; so is a name bound untyped to one (`t = held()`, `v: t`). An overload's
  tuple of functions a call gives (`k = () -> (&g, &p)`, `v: k()`) stays a function's value.
  Front cases for each, and the whole-reply forms (`return held()`, `t = held(); return t`,
  `return mk()`) among what stays.
- Found: `a-call-s-reply-as-a-call-s-whole-args-is-not-spread-into-them` (Inbox): `Box(made())` and
  `add(two())` are refused on `main` and here alike, where `Box(t)` compiles.
- Tests: `__tests__/front/core_types/tuple_slots.front.test.js` (each form refused, `(x)` unpacked, what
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

After the send-back, compiled on js, erlang and rust, `main` | branch (each the same on all three):

| Shape | main | branch |
|---|---|---|
| `return 1, if (k > 0) (a: 3) else (a: 4)`, handler and class's function | compiles | refused, line |
| `return v: if (k > 0) (1, 2) else null` | compiles | refused, line |
| `return v: t ?? 3`, `t` a tuple or null | compiles | refused, line |
| `f(x: if (k > 0) (1, 2) else (3, 4))`, handler and lambda | compiles | refused, line |
| `f(x: two())`, own function | compiles | refused (`'two()' replies …`), line |
| `f(x: p.two())`, instance; `f(x: C::two())`, class block; `f(x: Src.pair())`, op | compiles | refused, line |
| `...z = (v: two(), w: 1)` | compiles | refused, line |
| `super(x: (1, 2))`, `super(1, (1, 2))` | compiles | refused, line |
| stays: `if` as the whole reply; `result: t.a() as Integer` (one named value); `f(x: if … 1 else 2), w: k ?? 3`; `super(n, m)`; `f(x: one()), 1`; `f(x: Point(…)), 1` | compiles | compiles |

Not probed: a tuple through `Anything` (open, above); runtime, as nothing newly compiles.

After the second send-back, compiled on js, erlang and rust, `main` (f98984416) | branch (each the
same on all three):

| Shape | main | branch |
|---|---|---|
| `g = () -> (3, 4)`; `return v: g()`, handler and class's function | compiles | refused, line |
| `return f(x: g())`; `g = () -> (3, k: 4)`, `return 1, g()` | compiles | refused, line |
| `held` replying `...t = (1, 2)`: `return v: held()`, `return 1, held()` | compiles | refused, line |
| `t = held()` or `t = g()`, then `return v: t` | compiles | refused, line |
| `return v: if (k > 0) held() else 1` | compiles | refused, line |
| stays: `return g()`, `return held()`, `t = held(); return t`, `g(held())` of two params, `v: one(), w: 2` | compiles | compiles |
| stays: `k = () -> (&g, &p)`, `return w: 1, v: k()` | compiles | compiles |

Not run: nothing goes from an error to compiling. Not probed: a tuple through `Anything` (open,
above).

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

## Sent back from review (2026-12-28)

Every form this ticket lists is refused, and nothing legal broke in about 65 shapes compiled. But
`tupleOf` (src/validate.js) goes by how a value is spelled, a tuple written or a name: any other
expression whose value is a tuple still puts one in a slot, on `main` and the branch alike.

```brevity
two = () -> { return 1, 2, k: "a" }
f = (x: Anything) -> x
@go = (k Integer) -> { return 1, if (k > 0) (a: 3) else (a: 4) }
```

| Shape | main | branch (compiles; js and erlang replies) |
|---|---|---|
| `return 1, if (k > 0) (a: 3) else (a: 4)` | compiles | `re: [1, {a: 3}], ty: ['Integer', [{a: 'Integer'}]]` |
| `return v: if (k > 0) (1, 2) else null` | compiles | `re: {v: [1, 2]}` |
| `return v: t ?? 3`, `t` from `if (k > 0) (1, b: "x") else null` | compiles | `re: {v: [1, {b: 'x'}]}` |
| `f(x: if (k > 0) (1, 2) else (3, 4))` | compiles | `re: [1, 2]` |
| `f(x: two())` | compiles | js `re: [1, 2, {k: 'a'}]`; erlang `ex: {go: 'error'}` |
| `...z = (v: two(), w: 1)` | compiles | `re: {v: [1, 2, {k: 'a'}], w: 1}` |
| `super(x: (1, 2))`, `super(1, (1, 2))` | compiles | compiles: `super`'s args aren't walked |

The first is the message the note refuses (notes/tuples-don-t-nest-2026-12-24.md, Why), its `ty`
bracketed. Bound to a name first (`...o = if …`, `v: o`) the same value is refused.

1. A slot is refused by its value's type, whatever expression gives it: an `if`, `??`, a call as an
   arg (an own function's, an instance's, a class's, an op's, a term's construction) or in a tuple
   built. The general path, not a case for each row. A whole reply or a call's whole args stay.
2. `super`'s args checked as any call's.
3. A `front` case for each row above, and for an `if` whose value is a whole reply still compiling.
4. `__tests__/front/core_types/tuple_slots.test.js` renamed `tuple_slots.front.test.js`: as named,
   `front` doesn't run it, and js, erlang, rust and browser each do (jest.config.js).
5. No backslash before a backtick in `refuseTupleSlots`' comments. The error's line given in every
   case (a tuple written has none).
6. Ready again with the full suite.

Not in this ticket: a tuple through `Anything`, and as a Map's value
(`whether-a-tuple-through-anything-or-as-a-map-s-value-is-refused`).

## Sent back from review (2026-12-28, again)

Every step of the first send-back is met but one case of its step 1: a call that gives one value,
a tuple, in a slot. `severalValues` passes a call `madeTuple` counts as one value (that tuple),
and `tupleOf` returns null for every call, so the tuple goes into the slot unchecked:

```brevity
f = (x: Anything) -> x
held = () -> {
  ...t = (1, 2)
  return t
}
@lam = () -> {
  g = () -> (3, 4)
  return v: g()
}
@lamArg = () -> {
  g = () -> (3, 4)
  return f(x: g())
}
@heldReply = () -> { return v: held() }
@heldPos = () -> { return 1, held() }
```

Each compiles on `main` and the branch, on js, erlang and rust. Run on the branch:

| Op | js | erlang |
|---|---|---|
| `lam` | `re: {v: [3, 4]}, ty: {v: ['Integer', 'Integer']}` | `ex: 'v': the destructure got 2 values for 1` |
| `lamArg` | `re: [3, 4]` | `re: [3, 4]` |
| `heldReply` | `ex: 'v': … 2 values for 1` | the same |
| `heldPos` | `ex: 'value': … 2 values for 1` | `re: [1, [1, 2]], ty: ['Integer', ['Integer', 'Integer']]` |

Refused on the branch, as they should be: `mk = () -> (1, 2)` at file level, `g = &mk`, a class's
function, an `if` with such a call in a branch.

1. In `refuseTupleSlots`, a call in a slot whose one value is a tuple (`madeTuple`) is refused, by
   its reply's type, as any tuple in a slot.
2. A `front` case each: a lambda bound in a body (`g = () -> (3, 4)`; `v: g()`, `f(x: g())`), and a
   function replying a held tuple (`return v: held()`, `return 1, held()`).
3. Ready again with the full suite.
