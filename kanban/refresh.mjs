#!/usr/bin/env node
// Brings one ticket in Review up to main, from the main checkout (the work order's second duty,
// .claude/commands/work.md):
//
//   node kanban/refresh.mjs [<slug>] [--test "<command>"]
//
// A ticket in Review belongs to no station. Given no slug, it takes the first in Review whose
// branch on origin (kanban/review.mjs pushed it) doesn't hold main and no other station
// refreshes. It claims the ticket to refresh it (kanban/claim.mjs: the claim holds in Review,
// and one quiet 30 minutes is taken over), takes the branch as origin has it, in its worktree
// here or in one made for it, rebases it onto main, runs the lighter tests (refreshTestsFor:
// front and js as a smoke test, the erlang, rust and browser projects when their code changed,
// the shared test files the branch changes; `--test` names others) unless what main gained since the branch last
// passed here touches only what no test reads, pushes it, and releases the claim, the worktree
// it made removed. A rebase that doesn't apply cleanly is undone, and it and a failing run keep
// the claim and the worktree: settle it on the branch and run refresh.mjs <slug> again. A push
// another station beat (it refreshed the ticket first) releases the claim.
//
// A landing moves main, so a refresh makes way for one: none starts while a station holds the
// landing slot, and a landing claim drops every refresh claim. A refresh whose claim is dropped
// stops at its next step (before its tests, or before its push), and pushes nothing.
//
// Exits 0 refreshed (or nothing to refresh, or stopped for a landing), 1 for a conflict or a
// failing run to settle, and 2 when another station holds the claim on the ticket named, or the
// landing slot.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, tryGit, hasOrigin, mainBase, worktreeOf, ensureWorktree, conflictNote, originBranches, takeOrigin, dropWorktree, rebase, test as runTests, refreshTestsFor, pushBranch } from './branch.mjs';
import { take, release, holds } from './claim.mjs';

const say = (m) => process.stderr.write(`refresh: ${m}\n`);

// The tickets in Review whose branch is on origin (or, with no origin, in a worktree here).
function inReview(repo) {
  const list = path.join(repo, '.kanban', 'lists', 'review');
  const slugs = fs.existsSync(list) ? fs.readFileSync(list, 'utf8').split('\n').map(l => l.trim()).filter(Boolean) : [];
  const pushed = originBranches(repo);
  return { pushed, slugs: slugs.filter(s => pushed.has(s) || (!hasOrigin(repo) && fs.existsSync(worktreeOf(repo, s)))) };
}

// What became of the one ticket: { slug, result }, result one of `current` (main hadn't moved),
// `refreshed`, `conflict`, `failed`, `raced` (another station pushed it first), `claimed`
// (another station refreshes it), `landing` (a station holds the landing slot) or `dropped` (a
// landing claim dropped its claim); {} when no ticket needs it.
export function refresh({ slug: named = null, test = null, repo = git(process.cwd(), 'rev-parse', '--show-toplevel'), log = say } = {}) {
  const board = path.join(repo, '.kanban');
  const { pushed, slugs } = inReview(repo);
  const base = mainBase(repo);
  if (pushed.size) git(repo, 'fetch', '-q', 'origin', ...[...pushed].map(s => `+refs/heads/t/${s}:refs/remotes/origin/t/${s}`));
  const behind = (s) => !tryGit(repo, 'merge-base', '--is-ancestor', base, pushed.has(s) ? `refs/remotes/origin/t/${s}` : `t/${s}`);
  const candidates = named ? [named] : slugs.filter(behind);
  for (const slug of candidates) {
    if (!named && !behind(slug)) continue;
    const r = take(slug, 'refresh', { board, log });
    if (!r.ok) {
      if (r.landing) { log(`${r.by} lands ${r.ticket}: no refresh while it does`); return { slug, result: 'landing' }; }
      if (named) { log(`${slug}: ${r.by} refreshes it`); return { slug, result: 'claimed' }; }
      continue;
    }
    return { slug, result: step(slug, r.resumed) };
  }
  return {};

  // A refresh this station resumes goes on from its worktree (its conflicts settled there).
  function step(slug, resumed) {
    const made = !fs.existsSync(worktreeOf(repo, slug));
    const wt = ensureWorktree(repo, slug);
    let keep = false;
    let held = true;
    // Whether a landing claim dropped this refresh's.
    const dropped = () => {
      if (holds(slug, 'refresh', { board })) return false;
      held = false;
      log(`${slug}: a landing dropped the refresh: stopped, nothing pushed`);
      return true;
    };
    try {
      if (pushed.has(slug) && !resumed) takeOrigin(repo, slug);
      if (!resumed && tryGit(repo, 'merge-base', '--is-ancestor', base, `t/${slug}`)) return 'current';
      const conflict = rebase(wt, base);
      if (conflict) { keep = true; log(`${slug}: t/${slug} does not rebase cleanly onto main: ${conflictNote(wt, conflict)} (refresh.mjs ${slug})`); return 'conflict'; }
      if (dropped()) return 'dropped';
      if (!runTests(repo, slug, base, test, log, test ? {} : { choose: refreshTestsFor })) { keep = true; log(`${slug}: tests failed, in ${wt}: fix them, and run refresh.mjs ${slug} again`); return 'failed'; }
      if (dropped()) return 'dropped';
      try {
        pushBranch(repo, slug);
      } catch {
        log(`${slug}: another station pushed t/${slug} first`);
        return 'raced';
      }
      log(`${slug}: rebased onto main ${git(repo, 'rev-parse', '--short', base)}, tested and pushed`);
      return 'refreshed';
    } finally {
      if (!keep) {
        if (held) release(slug, { board });
        if (made) dropWorktree(repo, slug);
      }
    }
  }
}

const MAIN = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (MAIN) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const slug = args[0] && !args[0].startsWith('--') ? args[0] : null;
  let r;
  try {
    r = refresh({ slug, test: opt('--test') ?? null });
  } catch (e) {
    say(e.message);
    process.exit(1);
  }
  if (!r.slug) say('no ticket in Review is behind main');
  process.exit(r.result === 'conflict' || r.result === 'failed' ? 1 : r.result === 'claimed' || r.result === 'landing' ? 2 : 0);
}
