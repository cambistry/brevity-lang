---
created: 2026-12-15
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
