---
created: 2026-12-29
assigned: Chriss-Mac-mini
---
# Fix: a bracket's items mix commas and line breaks

Decision: notes/commas-or-line-breaks-2026-12-29.md (the user, 2026-12-29). Items in parens or
square brackets are separated by commas or by line breaks, all or nothing.

Problem: each of these compiles, on `main` (278a7effa):

```brevity
term Game(
  a: Integer,
  b: Integer
  c: Text
)
```

and the same mix in a List literal (`[1,` / `2` / `3]`), a call's args, a function's params, and
lines with no comma ending in one (`c: Text,`). The parser checks the separator in many places:
`expectEntryEnd` (src/parser.js) takes a line break or a comma after any item, and serves three of
them; the other lists read commas their own way.

Found by `syntax/mutation` (seed 1) on `t/the-compiler-refuses-what-doesn-t-fit`: a comma deleted
before a line break in a term's fields gives the same tree. It blocks that branch's last child,
`a-term-of-a-use-s-name-compiles`, from readying.

## Decisions (the user, 2026-12-29)

The note's open questions, answered:

- **A line holding several items in a list of lines** (`(a Integer, b Integer` then `c: Text)`):
  mixed, refused. A list whose items are separated by line breaks has no comma at its level.
  Commas inside a clause (`0, y -> y`) are that clause's own params, not the list's.
- **A trailing comma after a list of lines** (`a` / `b` / `c,` then `)`): mixed, refused.
- `__tests__/classes/subclasses.test.js` asserts `(a Integer, b Integer` / `c: Text)` compiles:
  it turns into a refusal.

## Expect

1. **A bracket's separator is decided once,** in one place in the parser, for every list in parens
   or square brackets: the first separator met sets it, and an item ending in the other is refused
   ("'Game' separates its fields by commas, so this line ends with one (line 4)", or the like).
2. **Every list kind takes it:** a term's fields, a header's entries, a call's args (named and
   positional), a function's params, a List, a tuple, a destructure, a type's slots.
   Ask what else parses a bracketed list.
3. **The note's open questions are asked before they're decided** (several items on one line of a
   list of lines; a trailing comma after a list of lines).

Tests: a `front` test of each refusal, by list kind, and of each form allowed; `syntax/mutation`
green at seed 1 with no new equivalence.
