#!/usr/bin/env node
// Readies a ticket's branch for review, from the main checkout:
//
//   node kanban/review.mjs <slug> [--test "<command>"] [--answers <slug>…]
//
// Work in Review stays on its branch, t/<slug>, in .worktrees/<slug>; it lands on main once the
// user accepts it (kanban/land.mjs). Here:
//   1. main catches up with origin/main (fast-forward only, never over the user's edits);
//   2. the branch rebases onto main; one that doesn't apply cleanly stops, left as it was;
//   3. the test command runs in the worktree (default `npm run test`) and must pass;
//   4. the branch is pushed to origin, so it can be reviewed, and the commit of main it passed on
//      is kept (kanban/refresh.mjs reruns the suite only when main moves on from it);
//   5. the ticket moves to Review, its claim removed, and each rejected ticket it `--answers`
//      with it (kanban/claim.mjs).
// The worktree stays.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { review as toReview } from './claim.mjs';
import { git, mainBase, worktreeOf, rebase, rebasing, conflictNote, test as runTests, pushBranch } from './branch.mjs';

const say = (m) => process.stderr.write(`review: ${m}\n`);

// The branch rebased, tested and pushed; the board move is the caller's. `log` takes each line said.
export function ready(slug, { test = 'npm run test', repo = git(process.cwd(), 'rev-parse', '--show-toplevel'), log = say } = {}) {
  const wt = worktreeOf(repo, slug);
  if (!fs.existsSync(wt)) throw new Error(`no worktree .worktrees/${slug}`);
  if (!rebasing(wt) && git(wt, 'status', '--porcelain', '--untracked-files=no')) throw new Error(`.worktrees/${slug} has uncommitted changes: commit them on t/${slug} first`);
  const base = mainBase(repo);
  const conflict = rebase(wt, base);
  if (conflict) throw new Error(`t/${slug} does not rebase cleanly onto main: ${conflictNote(wt, conflict)}`);
  if (!runTests(repo, slug, base, test, log, { always: true })) throw new Error(`tests failed (${test}); not ready for review`);
  pushBranch(repo, slug);
  log(`t/${slug} is on main ${git(repo, 'rev-parse', '--short', base)}, tested and pushed`);
}

const MAIN = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (MAIN) {
  const args = process.argv.slice(2);
  const slug = args[0];
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  // `--answers` takes the words up to the next flag.
  const at = args.indexOf('--answers');
  const end = args.findIndex((a, j) => j > at && a.startsWith('--'));
  const answers = at < 0 ? [] : args.slice(at + 1, end < 0 ? undefined : end);
  if (!slug || slug.startsWith('-')) {
    console.error('usage: review.mjs <slug> [--test "<command>"] [--answers <slug>…]');
    process.exit(64);
  }
  try {
    ready(slug, opt('--test') ? { test: opt('--test') } : {});
  } catch (e) {
    say(e.message);
    process.exit(1);
  }
  try {
    toReview(slug, { answers });
    say(`${[slug, ...answers].join(', ')} ${answers.length ? 'are' : 'is'} in Review`);
  } catch (e) {
    say(`ready, but the move to Review failed (${e.message}): run node kanban/claim.mjs review ${slug}${answers.length ? ` --answers ${answers.join(' ')}` : ''}`);
    process.exit(3);
  }
}
