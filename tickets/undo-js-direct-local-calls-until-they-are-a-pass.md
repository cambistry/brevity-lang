---
created: 2026-12-05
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

## Blocked

Waits on `the-bv-board-s-cursor-leaves-its-ticket-when-a-change-lands-under-load` (Blocked, mini),
and on the user's answer there: land its `paint!` fix.

With the direct calls reverted, `npm run test:board` fails two view tests, in each of 2 full
runs with no CPU hog: "a change on disk keeps the cursor on its ticket…" and "a claimed card
under the cursor keeps its handle in its station's colour" (the frame has Eta in its station's
colour, without the cursor's reverse video: the cursor isn't on Eta). Without the revert the
board suite is green (252/252); with it, each test alone passes (39/39 in `view.test.js`). So
the slower board shows the cursor-under-load failure that ticket holds a fix for, the one its
Blocked section asks to land "if the failure shows again". The fix's branch is only on the mini
station, so it couldn't be tried here.

Done: the revert, `WIP:` on `t/undo-js-direct-local-calls-until-they-are-a-pass` (the three
codegen files of `126cc847` reversed; the board's `paintBoard!` fix and `kanban/landed` kept).
The js project is green (6133).

Next: once the cursor fix lands, rebase, `npm run test:board` (twice), then `review.mjs` with
`--test "npm run test && npm run test:board"` and `--answers js-calls-a-local-function-directly`.
