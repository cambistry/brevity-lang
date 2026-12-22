# `T?` for nullable (2026-12-01)

## Decision
`T?` is `T | null`, in every position a type is written: cells and locals (`x *Text?`, `x Text?`),
params positional and named (`(t Ticket?, n: Integer?)`), type fields, generics and unions
(`List[Text?]`, `List[Text]?`, `Text? | Integer`), and so in interface documents and the plover
encoding, which see only the union.

- `?` binds to the type name, tighter than `*`: `*Text?` is a cell of a nullable Text.
- The lexer reads a name's `?` as part of it (`empty?`, a predicate). In a type position a
  capitalized name ending in `?` is the nullable type; after a type argument the `?` must follow
  the `]` directly (`List[Text]?`, not `List[Text] ?`).
- A named param's lone `key: T?` is always a type, never the param's local name.
- `x as T?? y` reads as `as T?` and a stray `?`, an error. (`as T ?? y` and `(x as T)` don't
  parse either: `as-before-null-coalesce-and-in-parens`.)
- Optional (may be absent) and nullable (may be null) stay distinct: `? nick: Text?` is legal.
  `redesign-optional-params` may change the optional prefix later.

## Open
- A header return type (`(…) : Text? { … }`) waits on `return-types-in-the-function-header`.
