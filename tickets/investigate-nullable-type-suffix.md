---
created: 2026-11-25
commit: https://github.com/cambistry/brevity-lang/commit/d96cb8d3674a08a24aec17d27c791ee014574855
---
# Investigate: `Type?` for nullable

Want: `carrying *Text? = null` in `kanban/speculative/board.bv`: `T?` means `T | null`.

Check that it parses, and conflicts with nothing, in every position a type appears:

- cell and local declarations (`x *Text?`, `x Text?`), with `?` binding to the type name, tighter than `*` (`*Text?` is a cell of a nullable Text);
- params, named and positional (`(t Ticket?, n: Integer?)`), and in interface documents;
- the header return type (`(…) : Text? { … }`);
- generics and unions (`List[Text?]` against `List[Text]?`, `Text? | Integer`);
- `as` beside `??` (`x as Ticket?? y` lexes as `???`: require a space or parens);
- the lexer: `?` already ends predicate names (`empty?`), so `Text?` lexes as one name; split it only for a capitalized name in a type position;
- **the existing optional-field prefix**, `type User (id Text, ? nickname: Text)` (`__tests__/types/type_named_construction.test.js`): optional (may be absent) and nullable (present, may be null) are different, and `? nickname: Text?` must read clearly;
- the opre type encoding and service documents.

## Decision (2026-11-30)

The optional-field prefix stays as is: optional (may be absent) and nullable (may be null) are
distinct, and `? nickname: Text?` is legal. `redesign-optional-params` may change optional fields
later. The rest of the checklist stands as written.
