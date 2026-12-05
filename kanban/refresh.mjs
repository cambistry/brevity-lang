#!/usr/bin/env node
// Keeps the tickets in Review current with main, from the main checkout (idle work):
//
//   node kanban/refresh.mjs [--test "<command>"]
//
// Each ticket in Review with a worktree on this station (.worktrees/<slug>): when main has moved
// past its branch, the branch rebases onto it, the test command reruns (default `npm run test`)
// unless what main gained since the branch last passed touches only what no test reads, and the
// branch is pushed again. A rebase that doesn't apply cleanly is undone and said, as is a failing
// run: each is the ticket's to settle, and the others go on. Exits 1 when any needs settling.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, tryGit, catchUp, worktreeOf, rebase, test as runTests, pushBranch } from './branch.mjs';

const say = (m) => process.stderr.write(`refresh: ${m}\n`);

// What became of each ticket in Review here: `current` (main hadn't moved), `refreshed`,
// `conflict` or `failed`; tickets without a worktree here aren't this station's.
export function refresh({ test = 'npm run test', repo = git(process.cwd(), 'rev-parse', '--show-toplevel'), log = say } = {}) {
  const list = path.join(repo, '.kanban', 'lists', 'review');
  const slugs = fs.existsSync(list) ? fs.readFileSync(list, 'utf8').split('\n').map(l => l.trim()).filter(Boolean) : [];
  const mine = slugs.filter(s => fs.existsSync(worktreeOf(repo, s)));
  if (mine.length === 0) return {};
  catchUp(repo);
  const base = git(repo, 'rev-parse', 'main');
  const result = {};
  for (const slug of mine) {
    const wt = worktreeOf(repo, slug);
    if (tryGit(repo, 'merge-base', '--is-ancestor', base, `t/${slug}`)) { result[slug] = 'current'; continue; }
    if (!rebase(wt)) { result[slug] = 'conflict'; log(`${slug}: t/${slug} does not rebase cleanly onto main`); continue; }
    if (!runTests(repo, slug, base, test, log)) { result[slug] = 'failed'; log(`${slug}: tests failed (${test})`); continue; }
    pushBranch(repo, slug);
    result[slug] = 'refreshed';
    log(`${slug}: rebased onto main ${git(repo, 'rev-parse', '--short', base)}, tested and pushed`);
  }
  return result;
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
  const unsettled = Object.entries(result).filter(([, r]) => r === 'conflict' || r === 'failed');
  if (Object.keys(result).length === 0) say('no ticket in Review has a worktree here');
  process.exit(unsettled.length ? 1 : 0);
}
