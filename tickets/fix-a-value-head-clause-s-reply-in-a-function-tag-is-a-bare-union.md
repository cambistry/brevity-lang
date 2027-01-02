---
created: 2026-12-30
blocked: design
---
# Fix: a value-head clause's reply in a function's tag is a bare union

Found working `a-rest-param-s-profile-in-a-function-tag` (parent
`a-dynamic-value-is-read-by-what-it-is`). The same on `main` 45ea535e2.

Problem: a clause whose head is a value (`0 ->`) takes only some values of its type, so a call of it
may reach the next clause, and its reply is joined with that one's. In the function's tag the join
stands as the reply itself, not as one value's type in it:

```brevity
k = (0 -> "zero", else -> 1)
@ref = () -> &k
```

replies `ty: ['%f', { args: ['Integer'], re: ['%or', 'Text', 'Integer'], writes: false }, { args: [['%many', 'Anything']], re: ['Integer'], writes: false }]`:
`re` reads as three values, `'%or'` among them. Its declaration prints `k replies null` (the front
test `functions/function_types.front.test.js`, "an else clause's profile").

Expect: the clause's `re` is an entry list, its one value the union: `re: [['%or', 'Text', 'Integer']]`;
its reply's tags those of one value. Or, if the join doesn't belong in the clause's own profile, its
own reply, `re: ['Text']`, with the join left to the call.

Tests: a runtime test of `@ref` on every target; the front test's `k replies` line.

## Blocked

**Question:** is `re: ["%or", "Text", "Integer"]` the bug? notes/wire-tagged-forms-2026-11-24.md ("A union's operands are flat") specifies this form: "A one-entry shape is the type alone, so `-> Integer | Text` is `"re": ["%or", "Integer", "Text"]`. The flattest form is the encoding." No later note changes it:
- wire-types-and-the-service-doc-2026-12-24.md restates collapse for one value (`"re": "Text"`).
- wire-values-carry-their-heads-2027-01-01.md renames `%` to `=`.

So the clause's `re` reads as one value, Text or Integer, not three values. `front`'s `replies null` is the replyTag every union reply prints (`body_ends`: `@chain replies null, (Integer) -> (Integer) | ()`).

Probed on `main` d105e0bb2: `@ref` gives the same tag on js, erlang and rust, `['%f', { args: ['Integer'], re: ['%or', 'Text', 'Integer'], writes: false }, { args: ['Anything'], re: ['Integer'], writes: false }]`. A call of the value replies `"zero"` (Text) for 0 and `1` (Integer) for 5 on all three.

- **A:** the note stands. The ticket is Won't Do.
- **B:** a signature's `re` becomes an entry list even for a union (`[["%or", "Text", "Integer"]]`), against the flat rule. That's a note change, and every reader of `re` follows it (`tag_fits`, `replyShapes`, each runtime).

Lean A: the form is the note's, and every target reads it alike.
