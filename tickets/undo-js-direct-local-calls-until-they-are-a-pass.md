---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/undo-js-direct-local-calls-until-they-are-a-pass
---
# Undo js's direct local calls until they are a pass

Answers the rejection of `js-calls-a-local-function-directly` (`126cc847`): land with
`--answers js-calls-a-local-function-directly`.

That commit made js call a private function of one clause, replying a scalar or a List of
scalars, through its method instead of as a message to itself, by name or by `&f`. It was
written into js codegen (`src/codegen/javascript/classes.js`, `expressions.js`, `preambles.js`),
where the ticket required "a compiler optimization pass, not core compilation, provable the same
as the rigorous approach."

Want:
- Revert the direct-call path in js codegen: every own call is a message to self again, as
  before `126cc847`.
- Keep the board fix that came with it: `paintBoard!` (`kanban/bv/__main__.bv`) reads the columns
  once, since a refresh landing between two reads left an index past the end. It stands on its
  own.
- Expect the board's key CPU to go back up (281 ms to about 389 ms in `kanban/profile-bv.mjs`);
  that's the cost until the pass lands.

The optimisation returns as `own-function-calls-are-direct`: its own AST pass before codegen,
off by a flag, the suite run both ways with the unoptimised run the reference, as
`src/flatten_classes.js` does. `js-calls-a-lambda-directly` (Hopper) should take the same form.

Done when the direct-call path is gone, the full suite and `npm run test:board` are green, and
the rejection is answered.

## Unblocked (2026-12-06)

The user dropped the cursor ticket's `paint!` fix (Won't Do) and moved this one back to WIP. The
board failures with the revert were the lists-model bug fixed by
`the-bv-board-s-lists-model-keeps-an-older-list-when-two-changes-to-it-overlap` (46846574):
rebased onto c6e30fd0, `npm run test:board` is green twice (255/255).
