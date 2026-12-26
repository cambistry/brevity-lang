# Front tests beside their sources (2026-12-26)

Settles the open "how the present tests move" of `front-end-tests-2026-12-22.md`, and supersedes
its decision 2's "its tests in `__tests__/front/`" for new and moved tests. Taken with the user,
2026-12-26 (`split-pre-codegen-tests-into-front-test-files`). The project's tests are named
`*.front.test.js` wherever they stand (the same day, `front-tests-are-named-front-test-js`).

## Decision

1. **A shared test file's pre-codegen tests move beside it,** to a `.front.test.js` of the same
   name: `keywords/self_as.test.js` → `keywords/self_as.front.test.js`. What stays in the original
   generates or runs code, on every target. A file whose tests are all pre-codegen is renamed.
2. **Pre-codegen:** compile errors, parse and AST checks, and typing and type checks that run no
   code. A refusal a codegen throws (a name only a target resolves, a target's own limit) stays
   with the targets until it is lowered into the front end
   (`the-refusals-a-codegen-throws-are-lowered-into-the-front-end`).
3. **Moved as they are,** so a moved test can't turn into a false positive: the same sources, the
   same assertions. Only the compile changes: `index.js`'s `compile` is the front end's (`__tests__/front/helpers.js`): every pass before codegen run, its warnings
   collected, no target chosen. A moved test isn't rewritten into the contract style
   (`compileTree`, `printContract`).
4. **A step that refuses a form and one that runs a corrected form are two tests:** the refusal in
   the front file, the run kept in place, each naming where the other is.
5. **Not moved:** tests of a runtime's library or a codegen module, the tooling's and the
   infrastructure's (they are no compile), and the reply-shape matrix, which its own retirement
   replaces. `__tests__/front/` stays where it is.

## Open

- Moving `__tests__/front/`'s tests beside their siblings.
- Whether a runtime library's unit tests (`runtime/equality.test.js`, `cam/wire_tokens.test.js`),
  which run once a target to no purpose, get a project of their own.
