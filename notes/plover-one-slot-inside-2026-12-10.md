# A one-slot tuple is its value inside a runtime too — 2026-12-10

The user, 2026-12-10. Supersedes, in `plover-one-slot-tuple-2026-12-09.md` ("Decided in building
it"), "Each runtime holds tuples as lists. A message is collapsed at the edge it leaves by and
bracketed at the edge it arrives by", and the same in `plover/README.md` (an `.mjs` actor's
`msg.op[0]` always its arg list, `re` a list). That note's rule stands and is applied as written:
a one-slot tuple is its value "on the wire as in the language", "wherever a tuple is written".

## The rule

- **No place holds a one-slot tuple in brackets:** not the wire, not a message within an actor or
  between a program's instances, not a runtime's dispatch or reply, not an `.mjs` actor's view of
  its messages, not a test's or a report's expected reply.
- **`[x]` as a tuple is refused wherever it's met,** not only where a message arrives from outside.
  Accepting it inside and converting at an edge is silent acceptance.
- **The edge collapse and bracketing go:** with one form throughout there is nothing to convert.

## Settled with it

- **Every value and every slot is typed** (`every-name-is-typed-2026-12-08.md`;
  `typed-tree-2026-12-09.md`, decision 7), inside a runtime as on the wire. So a one-element List
  is never taken for a tuple: its type says which it is, everywhere.
- **The port** is a follow-up of the 2026-12-09 rule, done promptly and in one piece of work, so
  the runtimes match it. The order of targets is free.
