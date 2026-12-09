---
created: 2026-12-08
---
# Rust's unknown type as `Value` goes

Follow-up of `no-type-is-a-compile-error-everywhere`, the part it didn't reach. `rustType`
(src/codegen/rust/types.js) takes an unknown type as `Value`, and `convertFromValue` gives `""`,
`0.0`, `false` for a value not of the type unless the bind is strict. With every reply's value
typed (that ticket), each place rust meets no type should be an internal error, `Value` only for
`Anything`, and the defaults strict.

Known shape it leans on: a call through a function value (`call_fn`) gives a `Value` that its
readers convert by its code (`_cfr = self.`); a typed one is now read into its type where it's
made (`fnValueTyped`, src/codegen/rust/expressions.js), flagged for those readers.

## Blocked

Waits on `no-type-is-a-compile-error-everywhere` (Review) landing: this works on its rust
changes (`fnValueTyped` and its readers, src/codegen/rust/expressions.js and statements.js),
which aren't on `main`. Nothing done yet. Next, once it lands: make `rustType` of no type an
internal error (`Value` only for `Anything`), run the rust project to list where it's met, type
each, then make `convertFromValue`'s defaults strict.
