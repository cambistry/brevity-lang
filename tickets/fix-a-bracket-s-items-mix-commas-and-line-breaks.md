---
created: 2026-12-29
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-a-bracket-s-items-mix-commas-and-line-breaks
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

## Done

- **One place:** `listItems(open, what)` (src/parser.js), a list's separator record. The first
  separator between two items sets it; one of the other kind throws: `Expected ',' at the end of
  the line (line 4): commas separate the fields`, or `Unexpected ',' (line 5): line breaks
  separate the args`. Line breaks an item took itself count as its list's. Every bracketed list
  loop takes its commas and line breaks through it, in place of its own checks.
- **Every list kind:** a term's fields, a header's entries and its destructure group, a call's
  positional and named args, a function's, a subclass's, a constructor's and a constructor
  profile's params, a List, a tuple replied, held or as a value, a List's and a tuple's
  destructure, a type's slots, a function type's inputs and outputs, an overload's clauses
  (a clause's own `0, y` stays the clause's), a `use`'s destructure, a service constraint's
  entry's params and returns.
- **Left out by the note's scope:** braces (a Map `{ k => v }`, a service constraint, a `use`'s
  `{ … }`) and lists in no bracket (a term's lineal fields, a bare tuple).
- **Gap fixed on the way:** a tuple held (`...t = (` / `1,` / `2` / `)`), a tuple as a value
  (`g(...(` …), a tuple's destructure on lines, and `(` / `x` / `)` took no line break at all on
  `main`; they take their items on lines as every other bracket does.
- **Kept:** a tuple's destructure still refuses a trailing comma (`(a,) = args`, a test in
  `core_types/structure.front.test.js`), though the note allows one where commas separate. The
  user's to confirm.
- Tests: `__tests__/front/syntax/list_separators.front.test.js`, 21 list kinds, each by commas and
  by line breaks (allowed) and in the three mixes (refused). On `main` every refusal fails, as do
  the 6 multi-line tuple forms. `classes/subclasses.test.js`'s mixed `(a Integer, b Integer` /
  `c: Text)` is written on lines; `unexpected.front.test.js` names params in its comma errors.
- `syntax/mutation` seed 1: green here, and on `t/the-compiler-refuses-what-doesn-t-fit` with this
  commit picked onto it. That branch as pushed is green without it too: the mutant the ticket
  names is in `a-term-of-a-use-s-name-compiles`'s work, not pushed, so not checked.
- The note's open questions answered in `notes/commas-or-line-breaks-2026-12-29.md`, with its scope.

### Probed

Compiled to the lowered tree (front; the rule is the parser's alone, so the targets get the
same tree): a term's fields, a header's entries, args, named args, params, a subclass's and a
constructor's params, a List, a tuple replied, held and as a value, both destructures, a type's
slots, a function type's inputs, clauses, a Map.

| Shape | `main` | branch |
|---|---|---|
| each kind, by commas / by line breaks | ok (but the 6 below) | ok |
| each kind, commas then a line break | ok | refused |
| each kind, `a, b` then `c` | ok | refused |
| each kind, lines then a trailing comma | ok | refused |
| Map `{ … }`, every spelling | ok | ok (out of scope) |
| tuple held, by commas / by lines | error | ok |
| named tuple held, on lines | error | ok |
| tuple spread as args, on lines | error | ok |
| tuple's destructure, on lines | error | ok |
| `(` / `7` / `)` | ok | ok |

Run on js and erlang (newly compiling shapes): held by commas `[1,2,3]`, held by lines
`[1,2,3]`, named `{a:1,b:"x"}` (`ty {a:Integer,b:Text}`), spread as args `6`, lone `7`,
destructure on lines `456`: both targets alike. Rust compiled, not run (no codegen change).
A service constraint's params and returns (`svc { get(…) -> (…) }`): `main` takes each mix, the
branch refuses it. Not probed: a header's destructure group, which a header refuses whole
(`file_singleton_header.front.test.js`).
