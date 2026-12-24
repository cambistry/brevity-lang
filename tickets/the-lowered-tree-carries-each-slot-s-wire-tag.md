---
created: 2026-12-22
depends_on: a-tuple-is-refused-as-a-slot-s-value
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
  type's tag), `value` (read off its value among `members`), `shape` (a Tuple's, read off its
  value, else a static `else`), `fn` (a function value's own, else the declared tag), `self`.
  It folds in `wireTag`, which codegen reads no more. A lambda's reply carries `replyFields`.
- **`typeTag`'s context is built once** (`typeTagContext`, src/codegen/type_table.js), for the pass
  and each target: the three copies of the type table's setup are one.
- **A Tuple's tag reduces `[T]` to `T` at every level**
  (notes/plover-op-args-bracketed-re-collapsed-2026-12-11.md; notes/tuple-is-no-type-2026-12-23.md):
  in a slot, and as each runtime tags a Tuple value (js `_bvTyOf`, erlang `bv_ty_of`, rust
  `bv_ty_of`). notes/tuple-2026-12-06.md's "always a list" is superseded there.

## Done

- `src/slot_tags.js` `tagSlots`, the front end's last step (src/compile_ast.js): each slot's
  `slotTag`; a tail `ImplicitReturn`'s; a Function's or FunctionDecl's `replyFields`. A slot with
  no type is an internal error there (rust's untagged-reply fallback gone).
- js `genTyBody`, erlang `genTyBody`, rust `genRustTyBody` emit `slotTag` alone: `replySlotType`,
  `fnTag`, erlang's cell fallback and rust's `rustNameTy` read are gone. Erlang's tail reply
  carries its `ImplicitReturn`'s tag. The three `replyFieldsOf` calls read `replyFields`.
- Reduced: js `BvObject.slotTy`, erlang `bv_reduce_ty_`, rust `bv_reduce_ty` (new). Rust clones a
  Tuple local the reply would move before its tag reads it (the E0382 on main).
- Contract: `Reply`/`Return`/`ImplicitReturn.slotTag`, `Function.replyFields` (front
  `values/slot_tags.test.js`, printer cases); `wireTag` off UNCONTRACTED. Allowlist: this
  ticket's six entries (15 reads) gone.
- Corpus codegen before the reduction: identical to main on js, erlang, rust (4055 sources); after
  it, js's preamble (`slotTy`) and erlang's and rust's Tuple tags change.
- Tests: `__tests__/core_types/tuple_wire_tag.test.js` (beside a value, a named slot, an
  `Anything` slot, taken apart from an instance's reply, a class's function after a guard and at
  its tail; every target); `tuple_spread`, `object_names` expectations reduced. js and erlang
  projects green (8560 each).

### The three bugs

- `a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed`: fixed here, positional and named, on
  every target, with its `destr` and `named` steps. Its own branch
  (`t/a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed`) is superseded: the user's to close.
- `a-function-value-in-a-slot-declared-wider-goes-out-untagged`: the tag is decided once (`fn`);
  js emits the value's own, erlang and rust keep no tag on a function value and read `members`.
  Filed `erlang-and-rust-read-a-function-value-s-own-tag` (top of To Do).
- `a-rest-param-s-profile-in-a-function-tag`: a signature form for "any further args" is a wire
  decision, the user's; unchanged here.

### Probed

E0382 below: main's rust doesn't build a script holding a Tuple written out beside a value.

| Shape | main js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `return v: (a: 1)` | `ty: { v: [{ a }] }` / same / same (the file's own step, green on main) | `ty: { v: { a: 'Integer' } }` (all, run) |
| `return (a: 1, b: "x"), 2` | `[[{ a, b }], 'Integer']` / same / E0382 | `[{ a, b }, 'Integer']` (all, run) |
| `return (p: (a: 1, b: "x"), k: 5)` | `{ p: [{ a, b }], k }` / same / E0382 | `{ p: { a, b }, k }` (all, run) |
| `v, k = b.two((a: 1, b: "x"), 4)`, `return v, k` | bracketed / bracketed / E0382 | reduced (all, run) |
| `x Anything = o` of `(a: 1)`, `return v: x` | bracketed / bracketed / E0382 | `{ v: { a } }` (all, run) |
| a class's function: guard `return (a: k, b: "x"), 1`, tail `return v: (a: 0)`, forwarded | bracketed / bracketed / E0382 | reduced (all, run) |
| `return r: (k, b: "x")`, `Anything`, `\| null` slots (two entries) | `['Integer', { b }]` | same |
| an arg built by an expression | `['Integer', ['Integer', { b }]]` | same |
| every other reply slot: static, union, `self`, function, lambda reply, tail value | — | generated code identical to main (corpus, three targets) |

| `return v: ((a: 1), 2)` | js `re: {v: [{positional: [], named: {a: 1}, …}, 2]}`, `ty` bracketed / erlang `re` right, `ty` bracketed / doesn't build | `re: {v: [{a: 1}, 2]}`, `ty: {v: [{a: 'Integer'}, 'Integer']}` (all, run) |
| `return ((a: 1), 2), 3` | as above | `re: [[{a: 1}, 2], 3]`, `ty: [[{a: 'Integer'}, 'Integer'], 'Integer']` (all, run) |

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
