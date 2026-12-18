---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-float-is-written-4e0-and-a-number-keeps-its-kind-in-a-union-slot
---
# A Float is written `4e0`, and a number keeps its kind in a union slot

Follow-up of `every-target-writes-and-reads-a-number-by-its-lexeme`, from its review.

Decided (the user, 2026-12-15): on the wire a value takes its most compact readable form. A
Float's lexeme is its shortest digits and an exponent, no `.0`, no `+`: `4e0`, `1.5e0`, `2.5e10`,
`1e-10` (rust's `{:e}`). Settles the canonical-Float item in
`notes/opre-untagged-scalars-2026-12-09.md`'s Open section: write it there as decided. Readers
already take either form. Text of a Float (`"#{x}"`, `1.5e+0`) is not this ticket.

Want:
- **The writers:** js `floatLexeme` (`src/codegen/wire_json.js`), erlang's `json_encode` of a
  float, rust `bv_float_value`: `4e0`. Tests that compare text follow.
- **A js Number is a Float where its tag allows one.** `lexemeIn` takes `Number.isInteger(x)` for
  an Integer, but in js an Integer is a BigInt:
  ```
  wireStringify({ re: 4, ty: ['%or', 'Integer', 'Float'] })   \ {"re":4,…}, read back 4n
  ```
  A `List[Integer | Float]` replies a `%or` tag per element (js and erlang), so a js actor's
  `[1, 4e0]` relayed through opre's host arrives with `4` an Integer. A Number under a tag that
  allows Float is written as a Float.
- **Tests the lexeme ticket asked for and didn't have**, in `number_lexeme.test.js`, every target:
  a fractional Float `1.5` received in a declared `Float` slot; a Decimal `1.10` received, declared
  and through `Anything`; a whole Float in a union slot (`List[Integer | Float]`) replied and
  received.

Related, not this ticket: `wireParse` reads a Decimal as a js Number, so
`12345678901234567.89` is rounded crossing the js host (as on `main`); it belongs with
`typed-tree-js-values-describe-themselves`.

## Done

- **The writers, `4e0`:** js `floatLexeme` (`toExponential`, its `+` dropped); erlang
  `bv_wire_float` (its Text's digits, no `.0`, no `+`), `json_encode`'s; rust `{:e}` in
  `to_wire`, and its lines by `bv_write_line`: serde_json signs a number's exponent (`4e0` it
  writes `4e+0`, even with `arbitrary_precision`), so rust's line writer walks the message,
  serde_json writing each string, and a number's text unsigned. Text of a Float is unchanged.
- **A value in a union slot is tagged with its own type** (`notes/opre-list-tags-2026-12-10.md`:
  no `ty` holds `%or`): js `_bv_tagged` (by `_bvAsKind`, a js Number a Float) and erlang
  `bv_msg_tagged_` (by `bv_as_kind`) tag a `List[Integer | Float]`'s `[1, 4e0]` as
  `['Integer', 'Float']`, as rust did. The ticket's `%or` per element (js and erlang) was that bug.
- **`lexemeIn`:** a js Number under a tag that allows a Float is a Float (an Integer is a BigInt).
- **A Decimal in a union slot stays a Decimal on js** (sent back): a union slot's tag is settled
  on the value as the program holds it, before `_bv_out` makes a `BvDecimal` a Number
  (`_bv_own_tags`, and `_bv_out_args` for a call's args): at a reply, a call, a `$new`, a cell's
  replay and its subscription. `_bv_tagged` reads no union.
- **Negative zero is `-0e0`** (sent back): js `floatLexeme`, and so the strict check, keep its
  sign, as erlang and rust write it.
- **The tests read the form:** the runners' strict read (`wireParse`'s `check`, erlang's and
  rust's, and js's own crossing) refuses a Float not in its compact form, so every Float reply and
  input in the suite checks its writer.
- **Found in probing: erlang wrote a Float literal with an exponent and no fraction as it came**
  (`1e-10` as `1e-10.0`, which Erlang doesn't read: the module didn't compile; the same on `main`).
  `erlFloat` writes `1.0e-10`, at each of the four literal sites.
- **Tests** (`number_lexeme.test.js`, every target): a fractional Float received; a fractional
  Decimal received, declared and as `Anything`; a whole Float in `List[Integer | Float]` replied
  (`['Integer', 'Float']`) and received (each element's Text, `1 4.0e+0`); a Decimal in a slot
  that allows a Float, as a literal, a declared List's, an arg's and through `Decimal | Float`
  (sent a Decimal and a Float); negative zero replied and received.
- The note: the Float form written in as decided, its Open item gone (a Decimal's scale stays
  open).

Not this ticket, filed: `js-a-guard-in-a-handler-of-a-union-param-reads-an-undefined-name`,
`js-a-list-in-interpolation-is-object-object` (Exterminate), both on `main` too. The Decimal
`1.10` the ticket names travels as `1.1` (a js Number has no scale); a Decimal's scale is the
note's open item.

### Probed

One script, js / erlang / rust, `main` at 9ee8c030 beside the branch. Each shape's param is
`Integer | Float`, sent `4` tagged Float and `4n` tagged Integer.

| Shape | main | branch |
|---|---|---|
| bare, named `(n: x)`, a file function's whole value, a lambda, a class's function, deferred, named arg | js, rust: each its kind (`Float`, `Integer`); erlang: no build (below) | the same on all three |
| guard `if (x > 100) { return x }` | js `ex: error`; rust answers | js `ex: error` (filed); erlang, rust answer |
| typed `v Integer \| Float = 4e0`, untyped `if (true) 4e0 else 1` | `4` `Float` | same |
| `[1, 4e0, 2.5e10, 1e-10]` replied | js `%or` per element; rust `['Integer', 'Float', 'Float', 'Float']` | all three `['Integer', 'Float', 'Float', 'Float']` |
| `id([1, 4e0])` through `Anything` | `['Integer', 'Float']` | same |
| `"#{x}"` | `4.0e+0` / `4` | same |
| a List in `"#{…}"` | js `[object Object]`, rust `[1,2]` | js the same (filed), erlang and rust `[1,2]` |
| erlang, the whole script | doesn't compile: `1e-10.0` | compiles |

After the send-back, the same on `main` 99522e26 beside the branch:

| Shape | main | branch |
|---|---|---|
| `[1.5, 2.5e0]` replied; declared `List[Decimal \| Float]`; an arg's `[d, 2.5e0]`; `(x Decimal \| Float) -> [x]` | js, erlang `%or` per element | js, erlang, rust `['Decimal', 'Float']` (tests) |
| the same through a guard `if (d > 1.0) { return mk(d) }`, a lambda's call, a named reply `(xs: mk(d))` | js, erlang `%or`; rust right | all three right |
| a call's args out: `Svc.take([d, 2.5e0])`, `Svc.one(d)`, `Svc.one(1.5)` | js, erlang `%or` | all three `Decimal` / `['Decimal', 'Float']` |
| `Svc.one(0.0e0 * -1.0e0)` sent; `@negativeZero` replied | rust sends `0` | all three `-0e0` |

Not probed: the browser project apart (it runs `number_lexeme` in the suite); a class function's
reply (my probe's class didn't build, on `main` too); a cell's subscription and a `$new`'s args
apart (the suite's cell and `$new` tests run the changed lines).
