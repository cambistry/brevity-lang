---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/typed-tree-js-values-describe-themselves
---
# Typed tree: js and erlang values describe themselves, crossing in one place

Phase 3 of `notes/typed-tree-2026-12-09.md` (decisions 7 and 8) for js, the browser and erlang,
from `notes/typed-tree-target-values-2026-12-15.md`. Filed by
`typed-tree-each-target-s-values-describe-themselves`. Folds
`typed-tree-erlang-values-describe-themselves` (the user, 2026-12-15): one branch, one
reply-shape run for both targets. The erlang half is under [Erlang](#erlang).

Today a string is Text, a Blob, an address or a lambda's label; a whole `number` is an Integer; a
tuple, a List and a term's wire form are told by their keys (`_bvAsKind`, `BvObject.pack`,
`_bv_is_cell`, …). Each wrong reply below is run (`id = (x Anything) -> x` unless said):

| Sent | Replied | Wants |
|---|---|---|
| a Float `4.0` | `re: 4, ty: "Integer"` | `re: 4e0, ty: "Float"` |
| a Decimal `1.10`, declared | `re: 1.1` | `re: 1.10, ty: "Decimal"` |
| inbound `"#<abc>"` tagged `*` | `ty: "Text"`, escaped | an actor |
| a Blob | `ty: "Text"` | `ty: "Blob"`, its wire form as today |
| `&g` | `ty: "Tuple"`, no `re` | the function value, its `%f` tag |
| `Q(3)` (a term of one field) | `re: 3, ty: "Integer"` | `ty: ":Q"` |
| `P(x: 1, y: 2)` | `ty: [[{…}]]` (bracketed) | `ty: ":P"` |
| a tuple `(head: 1, tail: 2)` | `re: [1, null]` (its `ty` right) | `re: { head: 1, tail: 2 }, ty: { head: "Integer", tail: "Integer" }` |
| inbound `null`, `x as List[Integer]` | passes, `List.size` 0 | refused, as on erlang: `[]` is the empty List |

Want:
- Representations of their own for an address, a function value, a tuple, a List and a term; a
  Blob a `Uint8Array`; an Integer always a BigInt. A value's kind is its class, its tag a function
  of it; the shape tests go.
- One conversion out (a value to its JSON and tag) and one in (JSON and `ty` to a value), numbers
  by their lexeme (`opre-untagged-scalars-2026-12-09.md`). The per-site packing in codegen
  (`wireValue`, `argWireVal`, `genReBody`'s wire forms) and the runtime's repeats (`#send`,
  `#fire`, `#childSend`, `#sendNew`, `#_wireOwn`) go.
- Decide (the note's Open): an own function's call passes values, or keeps its message round trip.

Each row above a runtime test on every target. A Blob's wire form (base64) is
`decide-a-blob-s-wire-form`'s, after this ticket: here a Blob is its own kind and keeps its tag, its
wire string as today.

## Rechecked (2026-12-15, after the typing pass, 0921876c)

At review of the investigation: a Decimal held as `Anything` and a tuple `(1, k: "a")` already
reply as wanted, so their rows are gone from the table; `(head: 1, tail: 2)`'s `ty` is right, its
`re` still a List cell. Added `null` taken as a List (the gap of
`session-2026-11-01-as-renders-or-fails.md`; erlang refuses it). A term loses its tag through an
`Anything` param, not bound to an `Anything` local (`notes/typed-tree-target-values-2026-12-15.md`).

## Decisions

- **An own function's call stays a message to self** (the user, 2026-12-15: (b) over (a)). Its args
  and reply are the values themselves, unconverted, as every message within the process is: the
  wire's conversion runs only where a message leaves the process. Direct calls stay
  `own-function-calls-are-direct`'s, as a pass.
- Values a message shares are never changed in place by either side: a runtime mark on a value
  (`_bvFirst`'s `_ty`) is the value's own, the same whoever reads it, or goes.

## Erlang

From the folded ticket. Today a binary is Text, a Blob, an address or a function value
(`bv_as_kind` calls each Text); a whole float is an Integer (`bv_as_kind`, `json_encode` writes
`4`); a pid and a fun have no kind (`Tuple`) and encode as `null`; a tuple is a `{Pos, Named}` pair
only while bound, a flat list with a trailing map once replied or passed; a term is put in its wire
form at each reply site (`erlTypeWireWrap`, eight sites); a Decimal leaves as a bare number and
comes back one unless the param says exactly `Decimal`. The table above is the cases, run on
erlang.

Want:
- Wrappers for an address, a Blob, a function value and a tuple (`{bv_addr, B}`, `{bv_blob, B}`,
  `{bv_fn, …}`, the pair kept through replies and args), so a bare binary is Text and a bare list a
  List; a float a Float whatever its value; a term a map to the crossing.
- One conversion out and one in, numbers by their lexeme; `bv_to_wire` per site, the shape guesses
  (`bv_wire_split_`, `bv_type_tuple_`, `bv_object_untyped_`, the `#<` prefix tests) and
  `bv_wire_call_`'s `Anything` tag for an untagged arg go.

## Decisions (order)

- **Before `opre-op-args-as-a-call-object`** (the user, 2026-12-15: the typed-tree work first).

## Progress

Working notes (`t/typed-tree-js-values-describe-themselves`, from f1c06081):
- The rows are `__tests__/values/values_describe_themselves.test.js`, on every target. At the
  start: Float and Decimal pass everywhere (the lexeme ticket); `null` as a List passes on erlang
  and rust; the rest fail on all three (rust's are `typed-tree-rust-values-describe-themselves`'s).
  The Decimal row wants `re: 1.1`: whether `1.10` keeps its scale is
  `decide-whether-a-decimal-keeps-its-scale`'s.
- Found: a reply's tag of an expression is read off `re` after `_bv_to_wire` (genTyBody's
  `inReply`), so `id(Q(3))` is tagged `Integer`; `~id` itself tags right, from `x`.
- Plan, each step green on js and erlang before the next:
  1. js: a reply's values raw in the handler, its tags off them, the wire form made after.
  2. js: a List its own class (its cells), so a tuple named `head`/`tail` is no List.
  3. js: an address (an actor held remotely), a function value, a Blob (`Uint8Array`) each its own.
  4. js: `null` no List (`as`, a param).
  5. js: one conversion out (a value to its JSON and tag, by what it is) at the crossing, one in;
     `wireValue`, `argWireVal`, `genReBody`'s wire forms and `#send`/`#fire`/`#childSend`/
     `#sendNew`/`#_wireOwn`'s repeats go; an own call carries values unconverted.
  6. erlang: the wrappers, one conversion each way.
- js done so far, the js project green (9167), every row passing on js:
  - A List's cell is marked (`_bv_cell`, `Symbol.for('bv.cell')`): a tuple named `head`/`tail` is no
    List. The walkers that rebuild plain objects (`mine`, `local`, `#_wireOwn`) keep the mark.
  - A Blob is a `Uint8Array`: its methods on its bytes, or on its UTF-8 read for a pattern, a trim, a
    split; a Text in a Blob slot its UTF-8 (`_bv_blob_of`); in by its tag (`_bvByTag`), out as its
    text (`_bv_sorted`); `as` either way; equal byte by byte.
  - An actor held by its address is a `BvAddr` (address and tag) where it enters a slot of `Anything`
    or a union (`_bvDyn`, genDestructure); the sends take it (`#send`, `#fire`, `#sendNew`,
    `#childSend`); out as its address. Typed slots keep the address string: their type says it.
  - An own function as a value carries its address and signature (`_bvFn`); out as its address.
  - `null` is refused as a List (`_bvAsTry`).
  - A handler's reply is held, its tags read off it, then put in its wire form (`genReBody`'s `held`,
    `genReWire`). A private function's body and a packed `return` (a guard's) still wire in place.
- erlang and rust: a one-value reply held, tagged, then wired; a Blob, an address or a function
  value in a dynamic slot wrapped (`{bv_dyn, V, T}`; rust `{"%dyn": v, "%dt": t}`), by its tag off
  the wire or its type in an own call; unwrapped by `as`, equality, a send's address
  (`bv_addr_str`), the wire. Every row passes on every target; js, erlang, rust, browser and dom
  projects green. The design in `notes/typed-tree-values-held-2026-12-15.md` (on the branch).
- Step 5, done so far (js and erlang projects green, 9167 each):
  - js: `_bv_out` (src/codegen/javascript/runtime/wire.js) converts a value by what it is (a term,
    a List's cells, a packed tuple, a Decimal); it runs where a reply leaves (the dispatch tail's
    `_wire`, a subscription's replay too: a route that posts out is marked `wire`), at the test
    `get`, at a cell's notice, and in `#send`/`#fire`/`#sendNew` for args. Handlers, private
    functions and packed returns reply values as held; `argWireVal` gives the held value.
    `wireValue`, `wireList`, `posWire`/`genReWire` are gone.
  - erlang: `bv_out_` (preambles.js) likewise, run in `handle_result`, the replay writer
    (`bv_publish_`), `bv_forward_` and `bv_op_msg_` (args), and the test `get`. `erlTypeWireWrap`
    and `genReplyFieldWire` are gone; a lone Tuple arg still goes as its entries at the call site
    (they are the args).
  - Rust's per-site forms stay the rust ticket's (`genRustReWireOne` for the rows here).
- After the user chose "do both" (2026-12-16):
  - js: an actor held remotely is a `BvAddr` everywhere (inbound by tag, `_bvByTag`; one under us,
    `#<:…>`/`#<..…>`, stays its string); every address-taking runtime method and the opre token
    functions unwrap it; `argsTy`'s guess that a `#<…>` string is an actor is gone. js green.
  - erlang: a Blob is `{bv_dyn, B, <<"Blob">>}` everywhere (`bv_blob_`; `as Blob`, inbound by tag,
    the Blob method dispatch unwraps its args and wraps a Blob result). erlang green.
  - erlang: an own call's args are tagged by their types at the call site (`erlCallArgTyped`,
    `{bv_arg, Args, Ty}`), in a handler, a lambda body and a List function's per-element call
    (`erlEachCall` by the element's type), never by what the values look like (the user: an
    internal message carries its `ty` as a wire one does). A spread reply is tagged by its
    binding's shape. Named values tagged `[#{…}]` are read by that tag.
  - erlang's shape-reading fallback (`bv_object_untyped_` in `bv_tuple_vals_`, `bv_object_args`)
    is set to raise, letting through only what is untagged by design (a void reply, null, a
    self-return, no args): 7 erlang tests still reach a lambda/instance path (forwarded replies,
    function values). Committed as WIP, erlang red.
- Decided (the user, 2026-12-16), in `notes/typed-tree-values-held-2026-12-15.md`: on erlang a tuple
  is always held as its pair `{Pos, Named}` in the process, never flattened (`structure_splat`,
  `bv_object_wire` only at the crossing, `bv_out_`); its named part a sorted keyword list
  `[{Name, Value}]`, not a map (the wire unchanged). Next: that rework (producers and readers
  together, the crossing converting a map to the list in and back out), the fallback deleted;
  then js's `#selfSend` (`BvObject.argsTy` tags by value) and rust's `bv_call_in` tagged by type;
  the note's Open item updated; then the reply-shape reports on all three targets, once.
- The held pair, done so far (erlang green, 9167): a reply, a forwarded or spread reply and a
  reply's destructure stay the pair (`structure_splat` gone from them; a destructure reads the
  pair `self_send` gives, by the reply's known shape). The fallbacks in `bv_tuple_vals_` and
  `bv_object_args` raise, letting through only what is untagged by design (void, null, a
  self-return, no args), and the whole suite passes so.
- Left: `bv_object_pack`'s own guess (`bv_object_untyped_`). Made to raise, 413 erlang tests fail:
  values sent between processes bare, not as `{bv_re, Re, Ty}` (an instance's call reply already
  is): a cell's `$get`, a subscription's kept value (`bv_child_sub_`'s `{kept, V}`), an outer read,
  a grant. 13 senders of `{bv_reply, …}`, 17 receivers. Next: each sends its value with its tag
  (a cell's its declared type's), so every receiver reads by `bv_tuple_vals_`; then the guess is
  deleted.
- Done (erlang green, 9167): the guess is deleted (`bv_object_untyped_` gone). A reply read from
  another process by the tag of the type the caller expects (`bv_object_typed_`, `packTyped`); an
  instance's constructor args by the class's declared params (`bv_object_shaped`); only nothing
  (`null`, `[]`, `#{}`) and a self-return pass untagged, as designed, and anything else raises.
- Next: the named part a sorted keyword list; js's `#selfSend` and rust's `bv_call_in` tagged by
  type; the reports.
- Done (erlang 9167, js 9167 green): erlang's named part is a sorted keyword list in the process
  (`bv_kw_`), a map only on the wire (`structure_splat` at the crossing) and as a term's fields; a
  spread reply and a List function's writer tail stay held (`bv_re_held_`). An own call's args are
  tagged by their types where it's made, on js (`genCallTags`, `#selfSend`/`#_ctxSend`'s `tags`)
  and rust (`bv_call_tagged`), a dynamic slot by its value. The note's table and Open updated.

## Done

On `t/typed-tree-js-values-describe-themselves`. js: a List's cell marked, a Blob a `Uint8Array`,
an actor held remotely a `BvAddr` everywhere, a function value its address and signature, `null`
no List; one conversion out (`_bv_out`) where a value leaves, an own call's args tagged by their
types (`genCallTags`). erlang: a Blob `{bv_dyn, B, <<"Blob">>}` everywhere, a tuple held as its
pair `{Pos, Named}` (Named a sorted keyword list) to the crossing, one conversion out (`bv_out_`),
own-call args tagged by type (`erlCallArgTyped`); every shape guess gone (`bv_object_untyped_`),
only what is untagged by design passing untagged. rust: an own call's args tagged by type
(`bv_call_tagged`). The rows are `__tests__/values/values_describe_themselves.test.js`, on every
target. Design in `notes/typed-tree-values-held-2026-12-15.md`. After the send-back: an actor
and a function value are their own values on erlang everywhere, decided by their tags (never a
`#<` prefix) on js and erlang; js's `BvObject.pack` refuses untagged values (every caller sends
its tags: private functions, lambdas, a lambda's args, actor creation, live text, a forwarded
reply, the browser host's replies); one conversion in on js and erlang, nothing inside reading a
wire form. Left to `typed-tree-rust-values-describe-themselves`: rust's Blob and actor their own
values outside a dynamic slot, its per-site wire forms (the note's Open).

### Probed

`npm run report:shapes` (`__tests__/types/reply_shapes.js`: every read × form × place, with the
wire rows and the programs, 4617 rows), `main` (f1c06081, a scratch worktree) beside the branch:

| target | main | branch | worse | better |
|---|---|---|---|---|
| js | 4187 | 4373 | 0 | 186: a rest param, bare and in parens (82); a call of a lambda, braced or not, replying its rest param (26); a term held by an `Anything` param (63); a recursive local function replying several values (10); a forwarded reply of a union, in a guard and its fall-through (4); the program of a rest param bound, then replied |
| erlang | 3986 | 4050 | 0 | 64: a term held by an `Anything` param, in every place and form |
| rust | 3335 | 3363 | 0 | 28: a term held by an `Anything` param |

- The first branch run had 2 worse on erlang: a lambda local's term value through an instance's
  function, bare and whole (`{"0":0,"__type":":Qn","n":1}` for `[0,{"n":1}]`). A handler's reply,
  held as its pair, was read by a caller's `self_send` as a term's wire form and made field `"0"`.
  Fixed: `bv_unwire_slot` leaves a held pair as it is. Tested in
  `__tests__/types/term_value_replies.test.js` (`viaEchoed`, every target; it fails on erlang
  without the fix). Erlang re-run after: 0 worse, 4050.
- Every row still failing fails on `main` too, by the same cause; each cause is an open ticket from
  the report's earlier runs (e.g. `a-rest-param-replied-whole`,
  `a-recursive-local-function-replying-several-values`,
  `erlang-a-lambda-passed-to-an-instance-that-calls-it-back-hangs`,
  `a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust`,
  `a-rebound-actor-name-is-an-internal-error`, `a-cell-typed-as-a-function-s-signature-isn-t-called`,
  `rust-a-recursive-local-function-passed-by-reference-doesn-t-build`, and rust's
  `typed-tree-rust-values-describe-themselves`).
- Not probed: browser and dom (the js target in a page; the suite runs every shared test there).


## Sent back from review (2026-12-16)

Probed on js and erlang, the branch (63f792d8) beside `main` (6b9a824c):

| Shape | main js | main erlang | branch js | branch erlang |
|---|---|---|---|---|
| `a Blob = "x" as Blob; b Blob = "x" as Blob; return a == b` | `true` | `true` | **`false`** | `true` |
| `return id((head: 1, tail: 2))` (`id = (x Anything) -> x`) | `{named, positional…}` | `ex: error` | **`re: [{head,tail}], ty: [[{…}]]`** | `ex: error` |
| `@union = (v Text \| Blob) -> v`, sent `[['hi'], 'union']`, `ty: 'Blob'` | `ty: Text` | `ty: Text` | `ty: Blob` | **`ty: Text`** |

1. **Regression, js:** two equal Blobs compare `false`. `_bv_eq` compares Uint8Arrays byte by
   byte, so the compiled `==` of two typed Blobs doesn't reach it. No test compares two Blobs.
2. **A tuple through `Anything`:** the row `@pair` replies the tuple directly; through `id` js
   replies it bracketed (a one-slot tuple, invalid everywhere) and erlang errors.
3. **erlang, a Blob into a union slot** is tagged `Text`; js tags it `Blob`.
4. **Asks neither done nor filed:** the conversion in (the note still says "Decision 8, one
   conversion each way, is still to come"); erlang's `bv_wire_split_`, `bv_type_tuple_` and
   `bv_dyn_`'s `#<` prefix test; js `BvObject.pack`'s untagged path (array positional, object
   named), where erlang now raises; erlang's actor and function value wrapped only in a dynamic
   slot (the note's Open), with no ticket owning it.

Before readying again:
1. Fix Blob `==` on js; a runtime test of two equal Blobs and two unequal, on every target.
2. A tuple through `Anything` replies `re: { head: 1, tail: 2 }, ty: { head: 'Integer', tail:
   'Integer' }` on js and erlang: a row in `values_describe_themselves.test.js`.
3. erlang tags a Blob arriving in a union slot `Blob`: a row.
4. Each ask in point 4 done, or filed and named in Done; the note's "still to come" line made
   true.

Decided (the user, 2026-12-16): point 4 is done on this branch, not filed: js's `BvObject.pack`
untagged path raises (its callers send their tags); one conversion in per target, erlang's
`bv_wire_split_`, `bv_type_tuple_` and `bv_dyn_`'s `#<` test gone; erlang's actor and function
value their own values everywhere.

### Answered (2026-12-16)

1. **Blob `==` on js:** `==` compiles to JS `===` only where a side is a Text, a Boolean or null;
   any other value compares by `_bv_eq`. Rows: two equal Blobs and two unequal (`blobEq`), every
   target.
2. **A tuple through `Anything`:** replies `re: { head: 1, tail: 2 }, ty: { head: 'Integer',
   tail: 'Integer' }` on js, erlang and rust (row `pairThrough`). A Tuple as a reply's one value is
   the reply: its shape's tag reduced (js `_bv_reply_of`, erlang `bv_held_ty_`, rust
   `bv_reply_held`); on erlang a call of `Anything` passes its reply on as held (`bv_re_held_`).
3. **A Blob into a union slot** is tagged `Blob` on erlang and rust: `bv_as` keeps a value held
   with its tag where the union names it. Rows for `Blob` and `Text` arriving.
4. **Done here, as decided:**
   - js `BvObject.pack` raises on untagged values (only nothing passes untagged); every caller
     sends its tags.
   - One conversion in: erlang's test-message args come in as a message's do
     (`bv_unwire_payload`); a term's fields come in by their declared types (js and erlang); a
     reply tagged with a type the program doesn't know comes in as the type its call expects
     (`bv_object_typed_`, `_bvReplyAs`). `as` reads a term only as its map (object): the
     flattened readings in erlang's `bv_as` and js's `_bvAsFields` are deleted.
   - `bv_wire_split_` and `bv_type_tuple_` (js `_bv_type_tuple`) are **not deleted**: they read
     the wire form `opre-one-slot-tuple-2026-12-09.md` decides (a type of one positional field
     travels as that field's value, `[]` stays `[[]]`, the named part last), and now run only in
     the conversion in, nowhere inside the process.
   - `bv_dyn_`'s `#<` test is gone, and js `_bvDyn`'s too: a value is an actor by its tag (a tag
     naming no type, not Text, a Blob or a scalar; a tag spelled under its sender read as the
     sender's type).
   - erlang's actor and function value are their own values everywhere (`bv_unwire_slot`). Rows:
     an actor through a typed slot into a List, and `==` of two (`held`, `sameActor`).
   - The note's line on decision 8 is true: a Crossing section says where each way happens.

