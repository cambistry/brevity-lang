---
description: Land every Accepted ticket on one green run of the combined tree
---

Bulk landing: every ticket in `.kanban/lists/accepted`, tested together once, then landed one by
one on that run. Never one full suite per ticket.

## Order

In `.kanban`, `git pull --rebase`; then `git fetch origin` in the main checkout. List each
Accepted ticket with what its branch changes (`git diff --name-only origin/main...origin/t/<slug>`),
and order them:

1. Test-only branches first (only `__tests__/` and fixtures).
2. Then by size, fewest files outside `__tests__/` first.
3. A branch that respells or moves much (hundreds of files, a syntax change) last.
4. Of two branches editing the same lines, the smaller first.

A ticket with no branch, already on `main`: `node kanban/claim.mjs accepted` moves it to Done.

## The combined tree

1. A scratch worktree of `origin/main` under `$CLAUDE_JOB_DIR/tmp`, detached, `node_modules`
   linked (its builds are every checkout's, src/build_root.js).
2. Each branch in order, `git merge --squash origin/t/<slug>`, committed `bulk: <slug>`.
3. A conflict is resolved there, keeping both sides' intent. Note each resolution: it's made
   again on the ticket's own branch when it lands.
4. After a respelling branch, respell what the branches before it added in the old form.
5. `npm run test` once, in that worktree: a single process, under the test lock
   (memory/testing.md). Red: fix the failure on the branch it belongs to (in the combined tree
   first, then on that branch), and run again. A failure that needs the user, or a fix beyond
   a mechanical one, stops the bulk landing and is reported.

## Landing

Green: from the main checkout, each ticket in the same order,

```
node kanban/land.mjs <slug> --message <file> --test true
```

with its message in a scratchpad file (a title saying what now holds, a short body, the
attribution lines). `--test true` stands on the combined run: `main` ends on the tree that was
tested. A conflict at a landing is the one met in the combined tree: resolve it the same way in
the ticket's worktree (`.worktrees/<slug>`, `git rebase main`), and land it again. A landing
that can't be resolved the same way stops the rest.

Last, check the combined tree and `main` agree (`git diff <combined> main` shows nothing but
`kanban/landed`), and remove the scratch worktree.

## Report

What landed, each with its commit; any ticket stopped and why; any resolution made by hand.
