---
created: 2026-12-29
---
# A multi-line list takes a trailing comma

Follow-up of `fix-a-bracket-s-items-mix-commas-and-line-breaks` (notes/commas-or-line-breaks-2026-12-29.md).
The user leans towards trailing commas on multi-line lists (2026-12-29).

Today: a list whose items are separated by line breaks refuses a comma after its last line, as a
mix (`Unexpected ',' (line 5): line breaks separate the args`):

```brevity
@f = () -> g(
  1
  2
  3,
)
```

and a tuple's destructure refuses a trailing comma even where commas separate (`(a,) = args`,
`core_types/structure.front.test.js`), though the note allows one there.

Expect:

1. The design settled with the user first: whether a trailing comma after a list of lines is
   allowed, and whether a destructure takes one as every other comma list does.
2. Whatever is decided, decided in `listItems` (src/parser.js), for every list kind, with its
   `front` tests in `__tests__/front/syntax/list_separators.front.test.js`, and the note updated.
