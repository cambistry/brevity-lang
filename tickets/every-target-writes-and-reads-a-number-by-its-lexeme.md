---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/every-target-writes-and-reads-a-number-by-its-lexeme
---
# Every target writes and reads a number by its lexeme

From `notes/typed-tree-target-values-2026-12-15.md` ("The number lexeme, broken everywhere").
Filed by `typed-tree-each-target-s-values-describe-themselves`.

`opre-untagged-scalars-2026-12-09.md` decided it: an Integer's lexeme has no fraction (`4`), a
Decimal's has its fraction (`4.0`, `1.10`), a Float's an exponent (`4e0`, `1.5e0`). No target
holds it: js and erlang write a whole Float `4`; every target strips a Decimal's trailing zeros
(`1.10` leaves as `1.1`, `2.00` as `2`); none writes a Float's exponent; each JSON reader takes `4`
for an Integer and `1.5` for a Float whatever the `ty`, so the kind survives only where the slot's
declared type converts it back.

Want: each target's JSON writer and reader keep the lexeme (a codec where the library can't, as
the note says), on every message and in the test harness's comparison. Runtime tests on every
target: a Float `4.0` and `1.5`, a Decimal `1.10` and `2.00`, an Integer past 2^64, each replied and
received, through a declared slot and through `Anything`.

Can go ahead of the three `typed-tree-*-values-describe-themselves` tickets: it needs only each
target's codec.

## Decisions (defaults taken)

- **A Float's canonical lexeme** (the 12-09 note's Open item) is Brevity's own Float text, as
  `Text` of a Float gives it: its shortest digits, one before the point, and a signed exponent
  (`4.0e+0`, `1.5e+0`, `2.5e+10`, `1.0e-10`). Valid JSON, and the same on every target. Recorded
  in the note's Open section for the user to confirm.
- **A Decimal's lexeme** is its held value with its fraction, a whole one's `.0` (`2.0`). It
  keeps no scale beyond what's held: `1.10` is held as `1.1` (a literal's trailing zeros are
  dropped, `parseDecimalLiteral`), and a received `1.10` reads as `1.1`. Whether a Decimal keeps
  its scale is filed as `decide-whether-a-decimal-keeps-its-scale`.

## Done

- **erlang:** `json_parse_number` reads a number by its lexeme: an exponent a float, a fraction
  `{bv_decimal, C, S}`, neither an integer. `json_encode` writes a float as Brevity writes one
  (`bv_str_float`, `4.0e+0`) and a whole Decimal with `.0`. `bv_as_kind` of a float is Float, a
  whole one too.
- **rust:** a Number's text is its lexeme, in the program as on the wire (`arbitrary_precision`
  keeps it). `bv_lexeme_kind` reads it; `bv_float_value` writes a Float with its exponent (`IntoValue`
  for f64, codegen's Float values and literals, a literal widened to a Float); `BvDecimal::to_value`
  keeps a fraction; `BvDecimal::from_value` reads a Float's lexeme; `bv_as_kind` and
  `bv_dyn_arith` go by the lexeme (a Float operand is Float arithmetic, not Decimal).
- **js:** a JS number is a Float, an Integer a BigInt (`_bvAsKind`, `#_wireOwnTy`). `receive`
  converts each arriving number by its tag (`_bvByTag`, through `_bv_message_map`).
- **The codec:** `src/codegen/wire_json.js` writes each number by its slot's tag and reads it by
  its lexeme; opre's host and every test runner use it. `bigint_json.js` is gone. With `check`, a
  number whose lexeme its tag doesn't allow reads as `"4: a lexeme of Integer, tagged Float"`, so
  a test sees it: on for erlang's and rust's replies. js's and the browser's inputs and
  constructor args cross through the codec too, as off the wire.
- `_bv_text_map` is a use of `_bv_scalar_map` (each scalar with its tag; copy-on-change), and the
  message walk `_bv_message_map` is shared by the codec and js's `receive`. A names-only Tuple's
  value under its list tag (`[{ a: 'Integer' }]`) is walked.
- Hydrate converts a Float or Decimal cell's value to its kind (erlang `bv_hydrate_`, rust), as
  `cam: [{ '~ratio': 3.14 }, 'hydrate']` has no tags.
- Tests: `__tests__/core_types/number_lexeme.test.js`, on every target: a Float `4.0` and `1.5`, a
  Decimal `1.10` and `2.00`, an Integer past 2^64, each replied and received, through a declared
  slot and through `Anything`.
- The 12-09 note's Open item on the Float form records the default. Filed
  `decide-whether-a-decimal-keeps-its-scale` and
  `rust-a-remote-call-replying-a-float-as-a-reply-s-field-doesn-t-build` (To Do).

### Probed

A scratch probe (not kept), each shape's reply, `main` (2a9102cb) beside the branch. On the branch
the harness also checks each number's lexeme against its tag; `main`'s harness can't.

| Shape | js main | js branch | erlang main | erlang branch | rust main | rust branch |
|---|---|---|---|---|---|---|
| a List of Floats `[4e0, 1.5e0]` | right | right | right | right | right | right |
| a List of Decimals `[2.00, 1.10]` | right | right | right | right | right | right |
| several values `4e0, 2.00` | right | right | right | right | right | right |
| a term's Float and Decimal fields | right | right | right | right | right | right |
| a lambda's Float, a captured Float | right | right | right | right | right | right |
| a class's function: a Float, a Decimal | right | right | right | right | right | right |
| `id([4e0, 2.00, 3])` through `Anything` | Float tagged Integer | right | Float tagged Integer | right | Float, Decimal tagged Integer | right |
| an `Anything` arg `as Float`, `+ 1e0` | right | right | right | right | right | right |
| a call to another actor `Svc.take(4e0, d: 2.00)`: its op | right | right | right | right | doesn't build (filed) | doesn't build (filed) |
| a remote `Anything` reply `2` tagged Decimal | tagged Integer | right | tagged Integer | right | tagged Integer | right |

The ticket's own cases: `number_lexeme.test.js`, 13 on each of js, erlang, rust, browser; on `main`,
10 of them fail (through `Anything`, and, once the harness checks lexemes, the declared ones on
erlang and rust). `npm run test` green (36701, opre 101). Not probed: a Float in a union slot's
reply, a Decimal past a Number's precision through the js harness (it compares Numbers).
