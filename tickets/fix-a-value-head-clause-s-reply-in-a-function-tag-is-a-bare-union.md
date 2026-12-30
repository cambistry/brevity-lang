---
created: 2026-12-30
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
