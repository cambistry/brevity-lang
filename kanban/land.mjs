#!/usr/bin/env node
// Lands a ticket's branch on main, from the main checkout:
//
//   node kanban/land.mjs <slug> --message <file> [--test "<command>"] [--answers <slug>…]
//
// The ticket's work is on t/<slug>, in .worktrees/<slug>. Each try:
//   1. main catches up with origin/main (fast-forward only; it stops over the user's
//      uncommitted edits, which it never touches);
//   2. the branch rebases onto main;
//   3. the test command runs in the worktree (default `npm run test`), unless it already
//      passed on a main whose later commits touch only what no test reads (kanban/landed,
//      notes/, memory/, top-level *.md);
//   4. the branch is squashed onto the commit it was rebased on (never onto `main` by name),
//      the slug appended to kanban/landed, with the message given;
//   5. main fast-forwards to it and is pushed. A push refused (another station landed first)
//      puts main back and tries again from 1.
// It all happens under the landing lease (kanban/claim.mjs), taken first and released last, so
// stations land one at a time: a station that finds another landing waits its turn. Then the
// worktree and branch go, and the ticket moves to Review, its claim removed (kanban/claim.mjs).
// Its open rejection is answered by the landed commit, and so is that of each rejected ticket
// it `--answers`, those moved back to Review with it (notes/rejection-comments-2026-12-02.md).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { review, takeLease, releaseLease } from './claim.mjs';

const TRIES = 5;

// Paths no test reads: a commit touching only these needs no rerun.
const UNREAD = /^(kanban\/landed|notes\/.*|memory\/.*|[^/]+\.md)$/;
export const touchesOnlyUnread = (files) => files.every(f => UNREAD.test(f));

const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).toString().trim();
const tryGit = (cwd, ...args) => { try { git(cwd, ...args); return true; } catch { return false; } };
const say = (m) => process.stderr.write(`land: ${m}\n`);

// `log` takes each line said along the way (stderr by default).
export async function land(slug, { message, test = 'npm run test', repo = git(process.cwd(), 'rev-parse', '--show-toplevel'), log = say } = {}) {
  const wt = path.join(repo, '.worktrees', slug);
  const branch = `t/${slug}`;
  if (!fs.existsSync(wt)) throw new Error(`no worktree .worktrees/${slug}`);
  if (git(repo, 'rev-parse', '--abbrev-ref', 'HEAD') !== 'main') throw new Error('the main checkout is not on main');
  const origin = git(repo, 'remote').split('\n').includes('origin');
  // One station lands at a time: the lease is held from the first rebase to the push.
  const board = path.join(repo, '.kanban');
  await takeLease(slug, { board, log });
  try {
    return await landHeld();
  } finally {
    releaseLease(slug, { board });
  }

  async function landHeld() {
    let tested = null;
    for (let i = 0; i < TRIES; i++) {
      // 1. main catches up with origin.
      if (origin) {
        git(repo, 'fetch', '-q', 'origin', 'main');
        const behind = !tryGit(repo, 'merge-base', '--is-ancestor', 'origin/main', 'main');
        if (behind) {
          if (!tryGit(repo, 'merge-base', '--is-ancestor', 'main', 'origin/main')) throw new Error('main and origin/main have diverged');
          if (!tryGit(repo, 'merge', '-q', '--ff-only', 'origin/main')) throw new Error('main cannot catch up with origin/main: uncommitted edits in the main checkout overlap');
        }
      }
      const base = git(repo, 'rev-parse', 'main');
      // 2. rebase.
      if (!tryGit(wt, 'rebase', '-q', 'main')) {
        tryGit(wt, 'rebase', '--abort');
        throw new Error(`${branch} does not rebase cleanly onto main`);
      }
      // 3. test, unless what main gained since the last pass touches nothing a test reads.
      const gained = tested ? git(repo, 'diff', '--name-only', tested, base).split('\n').filter(Boolean) : null;
      if (gained && touchesOnlyUnread(gained)) log(`main gained only ${gained.join(', ') || 'nothing'}: no rerun`);
      else {
        log(`testing: ${test}`);
        const r = spawnSync(test, { cwd: wt, shell: true, stdio: 'inherit' });
        if (r.status !== 0) throw new Error(`tests failed (${test}); nothing landed`);
        tested = base;
      }
      // 4. squash onto the base, the slug in kanban/landed.
      const landed = path.join(wt, 'kanban', 'landed');
      const lines = fs.existsSync(landed) ? fs.readFileSync(landed, 'utf8').split('\n').filter(Boolean) : [];
      if (!lines.includes(slug)) fs.writeFileSync(landed, [...lines, slug].map(l => `${l}\n`).join(''));
      // node_modules and rust/cache are a worktree's links, ignored, so never added.
      git(wt, 'add', '-A', '--', '.');
      git(wt, 'reset', '-q', '--soft', git(wt, 'merge-base', 'HEAD', 'main'));
      git(wt, 'commit', '-q', '-F', message);
      // 5. fast-forward main and push; refused, main goes back and the loop tries again.
      if (git(repo, 'rev-parse', 'main') !== base) continue;
      if (!tryGit(repo, 'merge', '-q', '--ff-only', branch)) throw new Error(`main cannot fast-forward to ${branch}: uncommitted edits in the main checkout overlap`);
      if (!origin || tryGit(repo, 'push', '-q', 'origin', 'main')) {
        git(repo, 'worktree', 'remove', '--force', wt);
        git(repo, 'branch', '-q', '-d', branch);
        log(`landed ${git(repo, 'log', '-1', '--format=%h %s')}`);
        return true;
      }
      log('the push was refused: another station landed first; trying again');
      git(repo, 'reset', '-q', '--keep', base);
    }
    throw new Error(`could not land after ${TRIES} tries`);
  }
}

const MAIN = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (MAIN) {
  const args = process.argv.slice(2);
  const slug = args[0];
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const message = opt('--message');
  // `--answers` takes the words up to the next flag.
  const at = args.indexOf('--answers');
  const end = args.findIndex((a, j) => j > at && a.startsWith('--'));
  const answers = at < 0 ? [] : args.slice(at + 1, end < 0 ? undefined : end);
  if (!slug || slug.startsWith('-') || !message) {
    console.error('usage: land.mjs <slug> --message <file> [--test "<command>"] [--answers <slug>…]');
    process.exit(64);
  }
  try {
    await land(slug, { message: path.resolve(message), ...(opt('--test') ? { test: opt('--test') } : {}) });
  } catch (e) {
    say(e.message);
    process.exit(1);
  }
  // Landed: a move to Review that fails leaves the landing as it is, and says how to finish.
  const repo = git(process.cwd(), 'rev-parse', '--show-toplevel');
  const commit = git(repo, 'rev-parse', '--short', 'main');
  try {
    review(slug, { commit, answers });
    say(`${[slug, ...answers].join(', ')} ${answers.length ? 'are' : 'is'} in Review`);
  } catch (e) {
    const again = `node kanban/claim.mjs review ${slug} --commit ${commit}${answers.length ? ` --answers ${answers.join(' ')}` : ''}`;
    say(`landed, but the move to Review failed (${e.message}): run ${again}`);
    process.exit(3);
  }
}
