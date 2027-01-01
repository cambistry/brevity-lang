---
description: Review a ticket in Review; none given, the top one and then each after it
argument-hint: "[slug | words describing the ticket]"
---

Review a ticket for the user. Arguments: `$ARGUMENTS`

A review is a question answered: read, probe, report, then wait. Start no other work, land
nothing, and move no ticket until the user says what to do with it.

## Which ticket

In `.kanban`, `git pull --rebase` first; then `git fetch origin` in the main checkout.

- **No arguments:** the top line of `.kanban/lists/review`. After the user decides on it and the
  decision is carried out, go on to the next from the top, one at a time, until Review is empty.
  An empty Review: say so and stop.
- **A slug** (a line of a list, or a file in `.kanban/tickets/`): that ticket, whatever list
  holds it. Say so if it isn't in Review.
- **Anything else is a description:** find the best match, among the tickets in Review first
  (slug, title, body), then every ticket. Name the one chosen in the first line. Two close
  matches: name both and ask which.

## Reading it

1. The ticket, whole: `.kanban/tickets/<slug>.md`. Its Done, Answered and Sent-back sections say
   what the worker claims; an earlier send-back's points are each checked.
2. The work: `git diff origin/main...origin/t/<slug>`, every file. No branch on origin: its
   `commit:` and whether that is on `origin/main`; a ticket settled by another's landing is
   checked against the tests on `main`.
3. Against the ticket: each case it names has a test, a runtime one on every target where codegen
   reads the change; nothing it asks for was dropped without being filed and named. Each of its
   Decisions is checked against what was built: a departure (a new actor, file or shape where a
   decision said otherwise), even one the worker wrote in as "Built", is the user's to confirm.
4. The notes its rule rests on (`notes/`, newest wins), where the change makes or leans on a
   language rule. A rule the ticket didn't ask for is flagged as the user's to confirm.

## Probing it

Read is not enough: probe the general path (memory/compiler.md, .claude/commands/work.md
"Self-review"). The same shape in its other places: handler and file level, a class's function, a
lambda; bare, named and as a function's whole value; a typed name and an untyped bind.

- A scratch worktree of the branch under `$CLAUDE_JOB_DIR/tmp`, detached, `node_modules` linked,
  removed after. Never the ticket's own worktree, never the main checkout.
- **Compile first** (cheap, no lock): each shape on js, erlang and rust, and the same on
  `origin/main`. What `main` compiles and the branch refuses is a regression; what both refuse is
  a gap left.
- **Run only what compiling can't settle,** js and erlang by default, rust where its codegen
  changed. Say in one line that a run is starting.
- **No test suite in a review** (the user, 2026-12-31): no jest run of any project, scoped or
  whole, the board's and the wire's included. Tooling is exercised by hand: its commands run
  against a scratch repo or clone, its functions called from a node script.
- **A probe is built and sent messages, not run through jest** (2026-12-09): a node script
  imports the worktree's `index.js` and the target's runner (`src/codegen/<target>/index.js`,
  `runner.setup({ workerId: 'probe', baseDir, extract, compile })`, `createActor(ctx, source)`,
  `sendAsync(msg)`, replies in `posts`), with a `.bv` file of the shapes and one op per shape.
  No test file, no lock, no wait behind another session's suite; `workerId: 'probe'` gives it a
  workspace of its checkout's own, apart from the test workers' (src/build_root.js). A shape that hangs
  takes the rest of that run with it: rerun the rest without it.
- A failure is checked before it's reported: a probe's own mistake (syntax, a writer with no `!`)
  is fixed and rerun, never reported as a finding.
- Say what wasn't probed.

## The report

Written for someone reading it cold. **Every example is complete** (the user, 2026-12-30): a
whole program that compiles as it stands, every class and name it uses defined in it, never a
fragment like `x = Box(0)` with `Box` left out; and beside it the Wire messages, each `→` sent
and `←` posted, as the probe recorded them, outbound sends included, on `main` and the branch.
It opens with the ticket's title and slug on a line of
their own, as in: **The lowered tree carries each slot's wire tag**
(`the-lowered-tree-carries-each-slot-s-wire-tag`). Then, in this order:

1. **Next line: the verdict's weight.** "Uncontroversial." when it is: the ticket's ask, done,
   tested, nothing found. Otherwise what makes it not: "A regression.", "A rule to confirm.",
   "Half the ticket."
2. **The ticket:** what was wrong or wanted, in two or three sentences, with the program and
   its Wire messages that show it:
   ```brevity
   @Box = () -> *{ @who = { return "public" } }
   @ask = { return @Box().who() }
   ```
   ```
   → { id: '1', op: 'ask', fr: 'c' }
   ← { id: '1', re: 'public', ty: 'Text', to: 'c' }
   ```
3. **The approach and the solution:** what the branch changes, by file, and its tests. Code where
   it carries the point: the form that now compiles, the reply that now goes out.
4. **Gaps noticed:** each with the code that shows it, and `main` beside the branch (a table
   where there are several). Regression, gap left, or nit: say which. What wasn't checked.
5. **Recommendation:** accept or reject, and every other step: a follow-up ticket (its subject,
   and the column it would go in by memory/workflow.md), a note on another ticket, a decision
   that is the user's.
6. **Last line, alone: the reply recommended,** as the user would type it, so it can be taken as
   written:

   ```
   accept with follow-up
   ```

   One of: `accept`, `accept with follow-up`, `accept with ticket note`, `reject`, `send back`.

## Carrying out the answer

Only on the user's word, and only that ticket (memory/workflow.md):

- **accept:** its line from `.kanban/lists/review` to the bottom of `lists/accepted`, committed
  `order`; then `git pull --rebase` and `git push origin kanban`, separate calls; check
  `origin/kanban` holds it. No branch and already on `main`: `node kanban/claim.mjs accepted`
  moves it on to Done.
- **with follow-up / ticket note:** the ticket filed, or the note added to the ticket named, in
  the same push. Report each in one line with its column.
- **reject:** to the `rejected` list, with a `## Rejected` section saying why.
- **send back:** to the top of Queued, with a `## Sent back from review (date)` section: the
  finding with its code, `main` beside the branch, and the numbered steps before readying again.
  Its branch stays on origin.

Then, with no arguments given, the next ticket.
