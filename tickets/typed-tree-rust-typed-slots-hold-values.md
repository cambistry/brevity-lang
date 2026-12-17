---
created: 2026-12-16
---
# Typed tree: rust's typed slots hold values that describe themselves

Stage 6 of `typed-tree-rust-values-describe-themselves`, split from it (its "may want splitting by
kind once started"): that ticket wanted the native/`Value` conversions through the generated code
gone, and stopped short of them.

Today a slot typed `Integer`, `Text`, `Blob`, `Decimal`, `Float` or `Boolean` holds a native Rust
value (`rustType`: `BigInt`/`i64`, `String`, `BvDecimal`, `f64`, `bool`), converted at each use
(`toJsonValue`, `convertFromValue`, `bv_val`, `bv_to_bigint`; about 260 sites, with the
arithmetic of `int_repr.js`/`dec_repr.js` and the method tables on the natives). A Blob in a
`Blob` slot is a `String`, the same as a Text: told apart by its slot's type alone.

Want: typed slots hold the program's `Value` too, and those conversions go.

## Open

- `notes/typed-tree-values-held-2026-12-15.md` (Open) has it that on rust a Blob and an actor held
  remotely are values of their own only in a dynamic slot. Whether a typed slot's natives stay
  (the type saying what the value is) or go (the value saying it, everywhere) is to settle before
  the code: the cost is the backend's typed arithmetic and method tables, rewritten on `Value`.
