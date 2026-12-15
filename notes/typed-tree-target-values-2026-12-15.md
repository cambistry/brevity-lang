# Each target's values, and where they cross — 2026-12-15

Findings for phase 3 of `typed-tree-2026-12-09.md` (decisions 7 and 8), answering its open point
"whether each target's in-memory values already describe themselves". Read from each target's
runtime and codegen; js probed by running compiled programs, erlang and rust by reading generated
code. Rules it measures against: `opre-list-tags-2026-12-10.md` (a
List's tag), `opre-op-args-bracketed-re-collapsed-2026-12-11.md` (a reply collapses),
`opre-untagged-scalars-2026-12-09.md` ("A number's lexeme is its kind", decided).

## The answer: no, on any target

On every target four groups of values share one representation, and the runtime tells their
members apart by shape:

| Shared by | js (and the browser) | erlang | rust (`serde_json::Value`) |
|---|---|---|---|
| Text, Blob, an actor's address, a function value | string | binary | `String` |
| Integer, a whole Float | `number` read as Integer when whole (BigInt in its own code) | float read as Integer when whole | `Number`, kind read off its text |
| a List, a tuple, a term's wire form | List cells `{head, tail}` by their keys; a tuple an object by its keys | list | `Array`; a tuple's splat an array with a trailing object |
| null, an empty List | `null` ends a List | `null` fits `List` | `Null` fits `List` |

What each holds of itself, by type:

| Type | js | erlang | rust |
|---|---|---|---|
| Integer | BigInt; an inbound number in an `Anything` slot stays a `number` | integer | `BigInt`; `Number` as a Value |
| Float | `number`; `4.0` emitted `4` | float | `f64`; as a Value, `Number` (NaN and infinity become `Null`) |
| Decimal | `BvDecimal`, apart in memory | `{bv_decimal, C, S}`, apart in memory | `BvDecimal`; as a Value a `Number`, its trailing zeros stripped |
| Text | string | binary | `String` |
| Blob | string, UTF-8 decoded (any bytes can't be held) | binary, kind `Text` | `String`, kind `Text` |
| Boolean, null | apart | apart (atoms) | apart |
| actor | an instance (apart), or an address string | a pid (its kind falls to `Tuple`), or an address binary | `"box/N"` in process, `#<…>` published; both kind `Text` |
| function value | `&f` a closure (kind `Tuple`, vanishes from JSON); a lambda a label string | an address binary, or a fun (encodes as `null`) | an address string |
| term | `{ __type, … }`, apart | map with `__type`, apart | object with `__type`, apart |
| tuple | `{ positional, named, … }`, by its keys | `{Pos, Named}` only while bound; a flat list replied or passed | `BvObject`; as a Value one of five forms (`%tuple`, `%arg`, `%re`, a cell's side tag, a splat) |
| List | cells `{ head, tail }` (or an array), by their keys | list | `Array` |

A term is the one value apart on all three, and it is put in its wire form at each site that
builds a reply or an arg, before the crossing, so it reaches the crossing looking like a List, a
tuple or its one field.

## What it does today (js, run)

Through `id = (x Anything) -> x` unless said:

| Sent | Replied |
|---|---|
| a Float `4.0` | `re: 4, ty: "Integer"` |
| inbound `4` tagged `Float` | `ty: "Integer"` |
| inbound `1.5` tagged `Decimal` | `ty: "Float"` |
| a declared Decimal `1.10` (no `Anything`) | `re: 1.1`; `12345678901234567.89` leaves as `12345678901234568`, read back an Integer |
| inbound `"#<abc>"` tagged `*` | `ty: "Text"`, escaped: an actor became Text |
| a Blob | `ty: "Text"` |
| `&g` | `ty: "Tuple"`, no `re` |
| a lambda | `re: "~_lambda_0", ty: "Text"` |
| `Q(3)` | `re: 3, ty: "Integer"`: the term gone |
| `P(x: 1, y: 2)` | `ty: [[{…}]]`, bracketed: malformed |
| a Tuple `(head: 1, tail: 2)`, no `Anything` | `re: [1, null]`, a List cell (its `ty`, `{ head: "Integer", tail: "Integer" }`, right) |

Rechecked on `main` 2a9102cb, after the typing pass: a Decimal held as `Anything` and a Tuple
`(1, k: "a")` reply as they should (`re: 1.5, ty: "Decimal"`;
`re: [1, { k: "a" }], ty: ["Integer", { k: "Text" }]`), so they're left out above. A term keeps its
tag bound to an `Anything` local (`v Anything = Q(3)` replies `ty: ":Q"`) and loses it through an
`Anything` param: the loss is at the crossing, not in the binding. On erlang, a declared Float
`4.0` replies `re: 4, ty: "Float"`, a Decimal `2.00` `re: 2`, an inbound `4` tagged `Float`
`ty: "Integer"`, as on js.

Erlang and rust weren't run otherwise; by their code the same holds wherever a value's kind is read off it:
a whole Float tagged Integer (erlang `bv_as_kind`, rust `bv_as_kind`; rust's `bv_wire_own_ty`
says Float, so the two disagree), a Decimal losing its scale (`json_encode`, `BvDecimal::to_value`),
a Blob tagged Text, a Text `#<…` taken for an address. Rust publishes any string shaped `box/7`
as an actor (`bv_wire_own`); erlang encodes a pid or a fun not converted first as `null`.

## null is no List

Settled: an empty List is `[]` (`opre-list-tags-2026-12-10.md`: `return []` is `re: []`,
`ty: ["%t", "List"]`), and `null` isn't one. js still takes it for one, the gap
`session-2026-11-01-as-renders-or-fails.md` names: `null as List[Integer]` passes (an inbound
`null`, its `List.size` 0), where erlang refuses it; a param typed `List[Integer]` refuses `null` on
js. In memory js ends a List's cells with `null`, and erlang and rust let `null` fit `List` (read,
not run). Rust's `as` not run.

## The number lexeme, broken everywhere

The decided rule (an Integer's lexeme has no fraction, a Decimal's its fraction, a Float's an
exponent) holds on no target: js and erlang write a whole Float as `4`, every target strips a
Decimal's trailing zeros (`2.00` leaves as `2`, an Integer), and none writes a Float's exponent.
Each JSON reader takes `4` for an Integer and `1.5` for a Float, so the kind survives only where
the receiving slot's declared type converts it back.

## The crossing: everywhere

Decision 8 wants one conversion each way. Today:
- **js:** a call of an actor's own function is a message round trip (`#selfSend` → `#dispatch` →
  reply), so the wire conversions (`_bv_to_wire` and back, Text escaping, the reply collapse,
  `argsTy`'s tags from shape) run on every in-process call. Replies are put in wire form in codegen
  (`wireValue`, `genReBody`) and again on the way out (`#_wireOwn`, `_bv_wire_lists`,
  `_bv_reply_of`); args in `argWireVal` and again in `#send`, `#fire`, `#childSend`, `#sendNew`.
- **erlang:** each reply site in codegen emits its own `bv_to_wire` (`erlTypeWireWrap`, eight
  sites), then the reply chain (`bv_wrap_reply_` → `bv_text_out_` → `bv_under_payload_` →
  `bv_wire_own_`); tags are made from values (`bv_ty_of`, `bv_object_ty_`) at the sites that send.
  Outgoing requests tag an untagged arg `Anything` (`bv_wire_call_`), not by its value.
- **rust:** inside the program a value moves between native and `Value` at every expression
  (`toJsonValue` about 80 call sites, `convertFromValue` about 106, `bv_val`, `bv_to_bigint`), and
  in-process calls carry `%arg`/`%re`/`%tuple` envelopes tagged by shape (`bv_call_in`, about 45
  codegen sites). The wire is crossed from four places out (reply, test `get`, publish, request)
  and three in. A request's Text isn't escaped; a reply's is.

## What would make them describe themselves

Per target, the shapes that collide get representations of their own, and the wire's JSON appears
only at the crossing:
- **js:** classes for an address (an actor held remotely), a function value (its address and
  signature), a tuple, a List and a term; a Blob as `Uint8Array`. An Integer is always a BigInt,
  a number arriving tagged Integer converted where it arrives; a Float a `number`. A kind is then
  its class (`typeof`, `instanceof`), and `_bvAsKind`'s shape tests go.
- **erlang:** wrappers for an address, a Blob, a function value and a tuple (`{bv_addr, B}`,
  `{bv_blob, B}`, `{bv_fn, …}`, the `{Pos, Named}` pair kept through replies and args), so a bare
  binary is Text and a bare list a List; a float a Float whatever its value; a term kept a map to
  the crossing.
- **rust:** one value type, an enum of the kinds (`Int`, `Dec`, `Float`, `Text`, `Blob`, `Bool`,
  `Null`, `Actor`, `Fn`, `Term`, `Tuple`, `List`), with `serde_json::Value` only at the two
  crossings. The largest change of the three: the native/`Value` conversions throughout the
  generated code go with it.
- **every target:** one outgoing conversion (a value to its JSON and its tag, the tag a function
  of the value) and one incoming (the JSON and its `ty` to a value), writing and reading numbers
  by their lexeme; an in-process call passes values, not messages.

## Open

- **A Blob's wire form.** No note gives one: today it leaves as a JSON string, and erlang emits
  bytes that aren't UTF-8 raw (invalid JSON). It needs one before a Blob can be told apart there.
- **An in-process call as a message.** js runs its own function calls through the message path;
  whether the one crossing takes them off it (values passed) or keeps the round trip with values
  that don't convert is a design choice for the js ticket.

