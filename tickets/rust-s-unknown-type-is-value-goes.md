---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-s-unknown-type-is-value-goes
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

## Done

- `rustType` of no type is an internal error (src/codegen/rust/types.js); `Value` is for
  `Anything` and the types it names (a List, a term, an actor). Across the rust project it met one
  place: a list destructure's untyped items (`[h, ...t] = xs`), which nothing typed.
- A list destructure's items are typed in `refuseUntypedBinds` (src/validate.js): its head an
  element of the List, its rest the List. Of a value not a List (a rest param's Tuple), they're
  refused ("'h' needs a type"). On `main` the reply that read one was refused instead, the
  destructure of a `List[Text]` param too.
- Rust's conversion into a scalar is strict by default (`bv_as`: a value not of the type fails, not
  `""`, `0.0`, `false`): off only where it's checked already (`as`, a param's expression default).
  The sites that turned it on restore it as they found it. A reference param (`t &Text`) is kept
  as the `Value` it's granted in a class's init (handlers.js): strict, it failed reading live
  text's parts as Text.
- Tests in `core_types/list.test.js`, every target: an untyped `[h, ...t]` of a local List and of a
  `List[Text]` param; a compile test of one of a rest param, refused.

## From review (2026-12-09)

Accepted. On the branch merged onto `main` 8c72a8bb the whole rust project passes (334 suites).
Left, on `main` too: `a-list-destructure-of-a-call-s-reply-or-in-a-recursive-function-or-a-lambda-is-wrong` (To Do).
