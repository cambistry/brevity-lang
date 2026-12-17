# On rust, a typed slot holds a native; a Blob is its bytes (2026-12-16)

Settles the Open item of `typed-tree-values-held-2026-12-15.md` ("whether those slots hold `Value`
too … or keep their natives").

## Decision (the user, 2026-12-16)

- **A typed slot keeps its native.** A slot typed `Integer`, `Decimal`, `Float`, `Boolean`, `Text`
  or `Blob` holds the Rust value of that type; a dynamic slot (`Anything`, a union, a List's
  element of either) holds the program's `Value`. The typed arithmetic and the method tables stay
  on the natives.
- **Each native says what it is.** That holds for every typed kind once a Blob has its own type:
  a Text is a `String`, a Blob is its bytes (`BvBlob`, a `Vec<u8>`), never a `String` and never
  its serialized form. `Value::Blob` holds the same bytes.
- **Serialized only at the wire.** A Blob's base64 (`blob-wire-form-2026-12-15.md`) is made where a
  message is written and read where one is read, nowhere inside the program.
- **The conversions stay,** between a typed slot's native and a dynamic slot's `Value`; each is
  chosen by the slot's `ty` (decision 6 of `typed-tree-2026-12-09.md`), never by the value's
  shape.

## Why

Decision 7 (values told apart by what they are) holds of a native once no two kinds share one:
only Text and Blob did, both a `String`. Holding `Value` everywhere would rewrite the backend's
arithmetic and method tables on the enum, match kinds at run time on every operation and lose
rustc's checking of generated code, to remove conversions that are sound when read off `ty`.
