#!/usr/bin/env node
// Keeps the tickets in Review current with main, from the main checkout (idle work, any
// station's):
//
//   node kanban/refresh.mjs [--test "<command>"]
//
// A ticket in Review belongs to no station: each with its branch on origin (kanban/review.mjs
// pushed it) is taken as origin has it, in its worktree here or in one made for the step and
// removed after; one already on main (landed before review stayed on the branch) has no branch
// there, needs nothing, and waits for acceptance. When main has moved past the branch, the branch rebases onto it, the test
// command reruns (default `npm run test`) unless what main gained since the branch last passed
// here touches only what no test reads, and the branch is pushed again. A rebase that doesn't
// apply cleanly is undone and said, as is a failing run, and a push another station beat (it
// refreshed the ticket first): each is left as it was, and the others go on. Exits 1 when a
// conflict or a failing run needs settling.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, tryGit, hasOrigin, catchUp, worktreeOf, ensureWorktree, originBranches, takeOrigin, dropWorktree, rebase, test as runTests, pushBranch } from './branch.mjs';

const say = (m) => process.stderr.write(`refresh: ${m}\n`);

// What became of each ticket in Review with a branch: `current` (main hadn't moved), `refreshed`,
// `conflict`, `failed`, or `raced` (another station pushed it first).
export function refresh({ test = 'npm run test', repo = git(process.cwd(), 'rev-parse', '--show-toplevel'), log = say } = {}) {
  const list = path.join(repo, '.kanban', 'lists', 'review');
  const slugs = fs.existsSync(list) ? fs.readFileSync(list, 'utf8').split('\n').map(l => l.trim()).filter(Boolean) : [];
  const pushed = originBranches(repo);
  const theirs = slugs.filter(s => pushed.has(s) || (!hasOrigin(repo) && fs.existsSync(worktreeOf(repo, s))));
  if (theirs.length === 0) return {};
  catchUp(repo);
  const base = git(repo, 'rev-parse', 'main');
  const result = {};
  for (const slug of theirs) {
    const made = !fs.existsSync(worktreeOf(repo, slug));
    try {
      const wt = ensureWorktree(repo, slug);
      if (pushed.has(slug)) takeOrigin(repo, slug);
      result[slug] = step(slug, wt);
    } finally {
      if (made) dropWorktree(repo, slug);
    }
  }
  return result;

  function step(slug, wt) {
    if (tryGit(repo, 'merge-base', '--is-ancestor', base, `t/${slug}`)) return 'current';
    if (!rebase(wt)) { log(`${slug}: t/${slug} does not rebase cleanly onto main`); return 'conflict'; }
    if (!runTests(repo, slug, base, test, log)) { log(`${slug}: tests failed (${test})`); return 'failed'; }
    try {
      pushBranch(repo, slug);
    } catch {
      log(`${slug}: another station pushed t/${slug} first; left to the next refresh`);
      return 'raced';
    }
    log(`${slug}: rebased onto main ${git(repo, 'rev-parse', '--short', base)}, tested and pushed`);
    return 'refreshed';
  }
}

const MAIN = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (MAIN) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  let result;
  try {
    result = refresh(opt('--test') ? { test: opt('--test') } : {});
  } catch (e) {
    say(e.message);
    process.exit(1);
  }
  if (Object.keys(result).length === 0) say('no ticket in Review has its branch on origin');
  const unsettled = Object.values(result).filter(r => r === 'conflict' || r === 'failed');
  process.exit(unsettled.length ? 1 : 0);
}
