---
created: 2026-12-22
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-lowered-tree-carries-each-slot-s-wire-tag
---
# The lowered tree carries each slot's wire tag

notes/codegen-decides-nothing-2026-12-22.md decision 1, for tags. Depends on `ty-is-the-one-type-field`.

Which `ty` a value goes out with (tagged or bare, a function's `%f` profile, a List's element,
a union's member) is chosen in each codegen: `ty_tags.js` (`isDynamicTy`, `wireTypes`), and
`genTyBody` and `tyOf` in js, erlang and rust, each with its own fallbacks. Bugs from it:
`a-function-value-in-a-slot-declared-wider-goes-out-untagged`,
`a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed`,
`a-rest-param-s-profile-in-a-function-tag` (Exterminate).

## Work

- The front end writes each wire slot's tag (static, or read from the value at run time) on the
  lowered tree, once, reduced as the wire wants (`[T]` to `T` at every level).
- Each codegen emits that tag; `genTyBody`/`tyOf` keep only their emission.
- The three bugs above checked, fixed by this or named.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Decisions

- **This ticket lowers a reply's slots** (default, 2026-12-24): each Reply's, Return's and tail
  value's field, and a lambda's reply, every `genTyBody` and `lambdaReplyTag`/`genLambdaHandlerInner`/
  `genClass`'s lambda tag. The note's other rows of "4. A slot's wire tag" (call args, a cell's
  `$set` and notify, accessor and inspect replies, `$as` clauses, spreads, a tail or untagged
  reply tagged from its value) are split to `the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag`
  (Queued, next).
- **The carrier** is `slotTag` on the field (src/slot_tags.js), one of five kinds: `static` (its
  type's tag), `value` (read off its value among `members`), `whole` (a reply that is a Tuple held
  whole, its one field: its shape read off it, else a static `else`), `fn` (a function value's own,
  else the declared tag), `self`. It folds in `wireTag`, which codegen reads no more. A lambda's
  reply carries `replyFields`. (Third send-back: `shape` became `whole`, which no slot takes; see
  Done.)
- **`typeTag`'s context is built once** (`typeTagContext`, src/codegen/type_table.js), for the pass
  and each target: the three copies of the type table's setup are one.
- **A Tuple's tag reduces `[T]` to `T` at every level**: gone with the third send-back. No slot
  holds a Tuple (notes/tuples-don-t-nest-2026-12-24.md), so no runtime reduces a Tuple's tag in one;
  a reply's tag is reduced as it was on `main`.

## Done

On `main` 80fa1f1cc (`a-tuple-is-refused-as-a-slot-s-value` landed), after the third send-back.

- `src/slot_tags.js` `tagSlots`, the front end's last step (src/compile_ast.js): each reply slot's
  `slotTag` (`static`, `value`, `whole`, `fn`, `self`); a tail `ImplicitReturn`'s; a Function's or
  FunctionDecl's `replyFields`. A slot with no type is an internal error there, as is a field typed
  by a Tuple that isn't its reply's one field (src/validate.js refuses it first). An overload's
  tuple of functions and the empty `()` are tagged by their types (`isOverload`, src/type_enc.js,
  shared with validate's `refuseTupleSlots`).
- js `genTyBody`, erlang `genTyBody`, rust `genRustTyBody` emit `slotTag` alone: `replySlotType`,
  `fnTag`, erlang's cell fallback and rust's `rustNameTy` read gone. `whole` emits what `main`
  read off the value (js `BvObject.shapeTy`, erlang `bv_object_ty_`, rust `bv_object().ty()` /
  `bv_object_ty`). The three `replyFieldsOf` calls read `replyFields`.
- `typeTagContext` (src/codegen/type_table.js): the three copies of the type table's setup as one.
- Rust `genRustFnReturn`: a function replying a Tuple held whole by name (`whole`) passes that
  Tuple on, as a spread does. On `main` a lambda's `...t = two(); return t` replied `re: [[1, {k}]]`.
- Out, per the send-back: the nested-Tuple runtime work (js `BvObject.slotTy`/`entry`, erlang's
  `bv_ty_of` reduction, rust `bv_reduce_ty`/`bv_unwire_entry`/`bv_tuple_value` holding and the
  Tuple-local clone) and its tests' steps; `tuple_spread`/`object_names` as on `main`. The
  `plover-op-args` citation went with the text it was in.
- Contract: `Reply`/`Return`/`ImplicitReturn.slotTag`, `Function.replyFields` (front
  `values/slot_tags.front.test.js`, printer cases); `wireTag` off UNCONTRACTED. Allowlist: this
  ticket's nine entries gone, `crossModuleTypes`' three reads one (`typeTagContext`).
- Tests: `values/slot_tags.front.test.js` (each kind, `whole` by `...t = two(); return t`);
  `__tests__/core_types/tuple_wire_tag.test.js` "a tuple held whole as the reply": a handler, a
  value read off `Anything`, past a guard and at the tail, in a lambda, from an instance, an
  overload beside a value, the empty tuple in a named slot; every target. Front and js projects
  green (656 suites, 10284 tests).
- Corpus (every multi-line template source in `__tests__`, 3462 sources × js/erlang/rust): code
  identical to `main` but for two sources, `tuple_held.front`'s overload slot and `clause_lists`'
  `result: ()` and `if (n > 0) () else ()`: tagged by their types where `main` read them off the
  value (the same tags at run time; erlang's overload is fixed, below).

**For the user to confirm:** the send-back's step 1 said `shape` goes. A reply that is a Tuple held
whole from a call (`...t = two(); return t`) still reaches the reply as its one field, typed by
the Tuple, and is tagged by its shape read off it, as on `main`: it is no slot, so it stays, as
`whole`, which `tagSlots` gives that field alone.

### The three bugs

- `a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed`: settled by the rule; no slot holds
  a tuple. Its own branch (`t/a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed`) is
  superseded: the user's to close.
- `a-function-value-in-a-slot-declared-wider-goes-out-untagged`: the tag is decided once (`fn`);
  js emits the value's own, erlang and rust keep no tag on a function value and read `members`.
  Filed `erlang-and-rust-read-a-function-value-s-own-tag` (top of To Do).
- `a-rest-param-s-profile-in-a-function-tag`: a signature form for "any further args" is a wire
  decision, the user's; unchanged here.

### Probed

Run on js and erlang by a probe (`main` beside the branch); rust through the test above (a hand
probe of rust answered `unhandled` on `main` too, a probe-workspace fault, not the code).

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `...t = two(); return t` (`two` replies `1, k: "a"`) | `[1, {k}]`, `["Integer", {k: "Text"}]` / same / same | same (all, run) |
| `...t = anyTwo("s"); return t` (`x Anything`) | `["s", 2]`, `["Text", "Integer"]` / same | same |
| past a guard (`if (n > 0) { return t }`) and at the tail | right / right | same |
| in a lambda, `return f()` | right / right / `re: [[1, {k}]]` | right (all, run) |
| from an instance, `...t = b.mk(); return t` | right / right | same |
| an instance's function replying it, through `c.fromFile()` | right on erlang | same |
| `return 1, h`, `h = (&g, &p)` | js `%f` tags / erlang `ty: ["Integer", ["Text", "Text"]]`, `re` escaped `\\#<:~g>` | `%f` tags, `#<:~g>` (all, run) |
| `return result: ()`; `if (n > 0) () else ()` | `{result: []}`; `[]` | same (all) |
| every other reply slot: static, union, `self`, function, lambda reply, tail value | — | generated code identical to `main` (corpus, three targets) |

Found beside it, on `main` too: a class holding an overload of file-level functions answers every
op `ex: error` on js; filed `a-class-holding-an-overload-fails-every-call-on-js` (Exterminate).

Not probed: a Tuple held whole in a cell (`@`-read) as the reply on rust at run time (its code is
`main`'s); deferred replies.

## Sent back from review (2026-12-24)

A Tuple nested in a Tuple, as a slot's value (the shape Probed left out), on js:

```brevity
@nested = { return v: ((a: 1), 2) }
```

| | `main` | branch |
|---|---|---|
| js | `re: {v: [{named: {a: 1}, named_types: {a: null}, positional: [], positional_types: null}, 2]}`, `ty: {v: [[{a: 'Integer'}], 'Integer']}` | the same `re`; `ty: {v: [{}, 'Integer']}` |
| erlang | `re: {v: [{a: 1}, 2]}`, `ty` bracketed | `re: {v: [{a: 1}, 2]}`, `ty: {v: [{a: 'Integer'}, 'Integer']}` |
| rust | doesn't build | as erlang |

js's inner tag is now `{}` (on `main` bracketed but whole), and its `re` carries its runtime's
Tuple object where `{a: 1}` belongs (on `main` too), which `BvObject.slotTy` reads.

Before readying again:
1. `return v: ((a: 1), 2)` replies `re: {v: [{a: 1}, 2]}, ty: {v: [{a: 'Integer'}, 'Integer']}` on
   every target: js's `re` without the runtime's Tuple object, its tag reduced at each level.
2. A nested Tuple, in a named slot and a positional one, in `__tests__/core_types/tuple_wire_tag.test.js`.

Seen beside it, on `main` too, not this ticket's: `x Anything = ((a: 1), 2)` binds two values to a
bind of one. js drops the `2` (`re: {v: {a: 1}}`); erlang and rust fail at run time
(`'x': the destructure got 2 values for 1`). It's refused nowhere.

### Answered (2026-12-24)

1. js builds a Tuple that is an entry of another as one value (`BvObject.entry`, its wire form with
   its shape beside it, as `BvObject.held` holds a Tuple), read off the entry's `ty`: its `re` is
   `{a: 1}` and its tag reduced at each level. erlang and rust were right already.
2. `__tests__/core_types/tuple_wire_tag.test.js`: a Tuple in a Tuple, named slot and positional,
   every target. js project green (8561).
3. The bind of one taking a Tuple of two: filed
   `a-tuple-written-out-of-several-values-bound-to-a-bind-of-one-is-refused` (Exterminate).

## Sent back from review (2026-12-24, second)

The written-out case is right on every target. Three shapes beside it aren't:

```brevity
two = () -> { return (a: 1), 2 }
@fromCall = {
  ...t = two()
  return v: t
}
@lam = {
  f = () -> { return v: ((a: 1), 2) }
  return f()
}
@deep = { return v: (((a: 1), 2), 3) }
```

| Shape | `main` | branch |
|---|---|---|
| `fromCall`, js | `re`: the runtime's Tuple object (`{named: {a: 1}, named_types: …, positional: [], …}`) for `{a: 1}`; `ty: {v: [[{a: 'Integer'}], 'Integer']}` | the same `re`; `ty: {v: [{}, 'Integer']}` (a regression) |
| `lam`, rust | `ty: {v: ['%t', 'List', [{a: 'Integer'}, 'Integer']]}` | the same |
| `deep`, rust | `ty: {v: [['%t', 'List', [{a: 'Integer'}, 'Integer']], 'Integer']}` | the same |

erlang right on all three; js right on `lam` and `deep`; rust right on `fromCall`. `fromCall` is the
send-back's rule in a Tuple held from a reply, not written out; `lam` is a lambda's reply
(`replyFields`, decision 1); `deep` is "`[T]` to `T` at every level".

Before readying again:
1. `fromCall` replies `re: {v: [{a: 1}, 2]}, ty: {v: [{a: 'Integer'}, 'Integer']}` on js: the value
   read off its own `ty`, wherever it came from.
2. Rust tags a Tuple in a Tuple by its shape, never `['%t', 'List', …]`: `lam` replies
   `ty: {v: [{a: 'Integer'}, 'Integer']}`, `deep` `ty: {v: [[{a: 'Integer'}, 'Integer'], 'Integer']}`.
3. Each as a step in `__tests__/core_types/tuple_wire_tag.test.js`, every target.

### Answered (2026-12-24, second)

1. js: a Tuple held as a value (`BvObject.wire`) holds its entries that are Tuples so too
   (`BvObject.entry`), at every level; `fromCall`'s `re` is `{v: [{a: 1}, 2]}`, its tag reduced.
2. rust: a Tuple of several values made a Value keeps its tags beside its entries (`toJsonValue`,
   `bv_tuple_value`, as `convertBranchExpr` did already; a one-slot tuple is its slot,
   `replyHoldsSeveral`), and a reply read again by its tag rebuilds an entry of a Tuple's shape as
   that Tuple (`bv_unwire_entry`; the reply itself and a trailing named-ones map stay as they are):
   `lam`, `deep`, and a nested Tuple from an instance's reply are tagged by their shape, never
   `['%t', 'List', …]`.
3. Steps in `__tests__/core_types/tuple_wire_tag.test.js`: `fromCall`, `inLambda`, `deep`, and Box's
   `@nest` through an instance, after a guard and at its tail. Every target.

| Shape | `main` (js / erlang / rust) | branch |
|---|---|---|
| `fromCall`, `inLambda`, `deep` | js `re` the runtime's Tuple object, `ty` bracketed / erlang `ty` bracketed / doesn't build | `re` as written, `ty` reduced at each level (all, run) |
| a class's `@nest` through an instance, guard and tail | as above | the same (all, run) |

Not probed, refused by the language on `main` and the branch alike: a name typed by a tuple shape,
a tuple written as a List's element, a held tuple as one arg (it is the call's args).

Rebased onto `main` e4d6b7934 (captures, call replies, Wire). The printer shows a node's whole
contract on one line, so a Reply's reads `reply forwards …, its field …, tagged <slots>` (a spread
`...`) and a Function's ends `, slots tagged <slots>`: `captures` and `call_replies` expectations
take the suffix.

## Sent back from review (2026-12-24, third)

The nested-Tuple work is right on the wire, and the rule it serves is gone: tuples don't nest
(notes/tuples-don-t-nest-2026-12-24.md, the user). A tuple of named slots standing last reads as the
reply's named part, so `return 1, (a: 3)` and `return 1, a: 3` are the same message, and the
branch's runtimes, holding the first as two values, disagree with the wire when they read it back:

```brevity
mixed = () -> { return [1, 2], (a: 3) }
Box = () -> *{
  @lst = { return [1, 2], (a: 3) }
  @num = { return 1, (a: 3) }
}
@localMixed = {
  ...t = mixed()
  return w: t
}
@instWhole = {
  b = Box()
  return b.lst()
}
```

| Shape | `main` | branch |
|---|---|---|
| `localMixed`, and `...t = b.num()` / `b.lst()` then `return w: t` | js `re` the runtime's Tuple object; erlang right, `ty` bracketed | js the Tuple object in `re` and `ty`; erlang `ex: error`; rust right |
| `instWhole` | js and erlang right, bracketed | js `ty: [[…List…], {}]`; erlang `ex: error` |

Every one of these is refused under the rule (`a-tuple-is-refused-as-a-slot-s-value`, Queued
just ahead, which this depends on).

Before readying again, on `main` with that ticket landed:
1. `slotTag`'s `shape` kind goes: no slot holds a Tuple. `static`, `value`, `fn`, `self` stay, and
   `replyFields`.
2. The nested-Tuple runtime work goes: js `BvObject.slotTy`/`entry`, erlang `bv_reduce_ty_`, rust
   `bv_reduce_ty`/`bv_unwire_entry` and the Tuple-local clone, and their tests' runtime steps
   (`tuple_wire_tag`'s nesting steps are the refusal ticket's).
3. What remains is the ticket's rule: each reply slot's tag decided once in the front end, each
   codegen emitting `slotTag` alone; its `front` tests and one rendering case per kind per target.
4. Nit: `src/slot_tags.js` and `tuple_wire_tag.test.js` cite `notes/plover-op-args-…`, now
   `wire-op-args-…`.

### Answered (2026-12-28, third)

1. `shape` is out of every slot: `whole` is its reply's one field alone, any other Tuple-typed
   field an internal error after validate's refusal. `static`, `value`, `fn`, `self` and
   `replyFields` stay. (`whole` for the user to confirm, in Done.)
2. The nested-Tuple runtime work and its steps are out: js `slotTy`/`entry`, erlang's reduction,
   rust `bv_reduce_ty`/`bv_unwire_entry`, the Tuple-local clone.
3. What remains is the rule: each reply slot's tag decided once, each codegen emitting `slotTag`;
   `front` tests per kind, a rendering step per kind on every target.
4. The `plover-op-args` citation went with its text in `src/slot_tags.js`;
   `tuple_wire_tag.test.js` is `main`'s with a describe added.
