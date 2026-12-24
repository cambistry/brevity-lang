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

Not probed: a Tuple nested in a Tuple (`((a: 1), 2)`) as a slot's value.
