---
created: 2026-12-29
---
# Fix: the mutation test compiles to js once per target project

Problem: `__tests__/syntax/mutation.test.js` is a shared test, so the js, erlang, rust and browser
projects each run it (jest.config.js), and each run calls `compile(…, { target: 'js' })` itself,
never the project's target: four copies of one run, same seed, same corpus, same mutants. In a
green full run that's 197 s (js) and about 164 s each (erlang, rust, browser): some 11 minutes of
CPU in a suite of 12, beside the tests it slows past their 5 s timeout. Each run:

- builds its corpus by compiling, to js, every literal in every test file of 8 characters or more
  holding `=` or `@` (`corpus()`), to keep 300 of them;
- compiles each of 1,200 mutants to js (`judge`), and tokenizes and parses the original program
  again for each.

What it asks (a mutant refused, the same tree, or another program) is the front end's to say
(notes/codegen-decides-nothing-2026-12-22.md): a mutant only a codegen refuses is a bug of its
own. And its corpus is "every literal that compiles today", so a test added anywhere re-deals
seed 1's sample (a comma deleted before a line break in a term's fields came up so on
`t/the-compiler-refuses-what-doesn-t-fit`).

## Expect

1. **The mutation test is a `front` test** (notes/front-end-tests-2026-12-22.md):
   `__tests__/front/syntax/mutation.front.test.js`, run once, each mutant judged by the lowered
   tree (`compileTree`), no codegen. It compiles only the programs it samples, drawing until it
   has its number, and parses each original once. It catches what it catches today: the
   equivalences carry over.
2. **The suite is swept for others of its kind:** a shared test that doesn't compile for the
   project it runs in (a target written in its own code, or the compiler called past the helpers),
   or that asserts only what the front end decides (a compile error, a tree's facts). Each is moved
   to `front`, or made to test its project's target, or named here with why it stays. Found so far:
   - `__tests__/compile/output.test.js`: compiles to js and to rust by name, run in four projects
     (erlang not checked at all).
   - 19 shared tests import `compile`/`extract` from `index.js`; 26 assert compile errors with no
     runtime step. Each to be read, not moved on the count.

Tests: the moved test green, run once; `--listTests` per project shows each moved file only in
`front`.
