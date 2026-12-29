---
created: 2026-12-16
---
# Typed tree: rust should hold a Blob as its bytes, typed slots their natives

Stage 6 of `typed-tree-rust-values-describe-themselves`, split from it (its "may want splitting by
kind once started"): that ticket asked for the native/`Value` conversions through the generated code
to go, and stopped short of them.

Today: a slot typed `Integer`, `Text`, `Blob`, `Decimal`, `Float` or `Boolean` holds a native Rust
value (`rustType`: `BigInt`/`i64`, `String`, `BvDecimal`, `f64`, `bool`), converted at each use
(`toJsonValue`, `convertFromValue`, `bv_val`, `bv_to_bigint`; about 260 sites, with the arithmetic
of `int_repr.js`/`dec_repr.js` and the method tables on the natives). A Blob in a `Blob` slot is a
`String`, the same as a Text: told apart by its slot's type alone.

## Decided (the user, 2026-12-16)

`notes/rust-typed-slots-hold-natives-2026-12-16.md`: typed slots keep their natives, and the
conversions stay, each chosen by the slot's `ty`. A Blob is held natively as its bytes, its own
type (`BvBlob`, a `Vec<u8>`; `Value::Blob` the same bytes), never a `String` or its base64:
serialized only where a message is written or read.

## Expect

- `BvBlob` for a slot typed `Blob`, and `Value::Blob` holding bytes: the Blob methods, `as`
  between Text and Blob (a non-UTF-8 Blob as Text a runtime error), equality, and the base64 at
  the two crossings only.
- Each native/`Value` conversion reads the slot's `ty`: none chooses by the value's shape.
- Tests on every target: a Blob through a typed slot, an `Anything`, a `Text | Blob` union and a
  List, replied and compared; a Blob of non-UTF-8 bytes round-tripped.
