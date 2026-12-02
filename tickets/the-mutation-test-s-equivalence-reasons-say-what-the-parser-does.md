---
created: 2026-12-01
---
# The mutation test's equivalence reasons should say what the parser does

Found in discussion (2026-12-01). `__tests__/syntax/mutation.test.js` accepts a mutant that
compiles when it falls under a listed equivalence, each with a reason. One reason is false:

```js
if (m.kind === 'delete' && m.type === 'COLON') return 'in a signature, `name: Type` is `name Type`';
```

`(a: Integer)` is a named param and `(a Integer)` a positional one: different ASTs
(`positional: false` against `true`), and a service's document records which. The line sits in
the same-AST block, so it fires only where deleting a colon leaves the AST the same: some
narrower position than "a signature".

Want:

- Find the position that line covers (run the sweep, `npm run test:mutants`, and log its hits),
  and word the reason as what's true there, or drop the line if nothing reaches it.
- Read every other reason in `accepted()` against the parser the same way: for each, a source
  pair that shows it, checked by parsing both. Correct or remove any that claim more than is so;
  a reason that covers two different cases becomes two.
- Look for the same claim elsewhere: `LANGUAGE_OVERVIEW.md`, `LANGUAGE_FEATURES.md`, the
  `__tests__/**/*.md` guides, and comments in `src/parser.js`, wherever a doc says two spellings
  are the same.

Done when each reason states a rule the parser has, and the mutation test still passes.
