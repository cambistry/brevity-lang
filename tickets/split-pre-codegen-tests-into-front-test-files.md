---
created: 2026-12-26
---
# Split pre-codegen tests into `.front.test.js` files

notes/front-end-tests-2026-12-22.md (decisions 1, 2, 5; its open "how the present tests move").
Taken with the user, 2026-12-26.

The shared test files (`__tests__/**/*.test.js`, run on js, erlang, rust and browser) mix front-end
tests with codegen tests. A compile error, a parse or a typing-pass check runs four times, once
through a Rust build. Every pre-codegen test moves to a `.front.test.js` file next to the file it
came from (`keywords/self_as.test.js` → `keywords/self_as.front.test.js`). It runs once, in the
`front` project. What stays in the original file is codegen: it generates or runs code, on every
target, as now.

## Pre-codegen

Compile errors (`expect(() => compileSource(...)).toThrow(...)`), parse and AST checks, and typing
and type checks that run no code. Generated-code checks (`compile/output.test.js`,
`compile/generated_names.test.js`) are codegen and stay.

Stay per-target:
- a refusal that depends on the target, e.g. a lacking target's test that a capability's forms
  are compile errors there (`lacks` in its `jest.json`);
- `.dom.test.js` files, validation included (`html/di_validation.dom.test.js`).

## Work

- `jest.config.js`: `front` also matches `**/__tests__/**/*.front.test.js`, and the target and dom
  projects ignore that suffix. `__tests__/front/` is unchanged and stays where it is (moving it
  beside its siblings is later refactoring).
- **Move with as little change as possible,** so a moved test can't turn into a false positive:
  the same sources, the same assertions, the same helpers. A test that only needs a target to
  compile gets the front end's compile without a target and nothing else (no rewrite into the
  `compileTree`/`printContract` contract style).
- **Mixed steps split.** An `it` or describe that expects a compile error and then runs a corrected
  form goes in two: the error to the front file, the run kept in place. Keep one together only for
  a highly compelling reason to show them side by side, and say why in the ticket.
- A file that ends up entirely front-end is renamed to `.front.test.js`, leaving no empty sibling
  (e.g. `types/typing_pass.test.js` if that holds).
- Every moved test still runs and passes in `front`. Check that test counts add up per file
  (before = front + codegen kept) and that nothing is lost.
- notes/: a dated note that the split lives in `.front.test.js` files beside their sources,
  superseding decision 2's "its tests in `__tests__/front/`" for new and moved tests.

## Out of scope

- `__tests__/wire/` (its own project).
- The reply-shape matrix files (`reply_shapes.js`, its matrix tests), which
  `retire-the-reply-shape-matrix-for-targeted-tests` replaces.
- Moving `__tests__/front/`.
