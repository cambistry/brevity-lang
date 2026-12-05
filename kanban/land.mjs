#!/usr/bin/env node
// Lands an Accepted ticket's branch on main, from the main checkout:
//
//   node kanban/land.mjs <slug> --message <file> [--test "<command>"] [--answers <slug>…]
//
// The ticket's work is on t/<slug>: in .worktrees/<slug>, or, from another station, on origin,
// where kanban/review.mjs pushed it (a worktree is made from it). Each try:
//   1. main catches up with origin/main (fast-forward only; it stops over the user's
//      uncommitted edits, which it never touches);
//   2. the branch rebases onto main;
//   3. the branch is squashed onto the commit it was rebased on (never onto `main` by name),
//      the slug appended to kanban/landed, with the message given;
//   4. main fast-forwards to it;
//   5. the test command runs on that merge, in the worktree (default `npm run test`): always on
//      the first try, and on a later one unless what main gained since touches only what no test
//      reads (kanban/landed, notes/, memory/, top-level *.md). Red, main goes back to where it was;
//   6. main is pushed. A push refused (another station landed first) puts main back and tries
//      again from 1.
// It all happens under the landing lease (kanban/claim.mjs), taken first and released last, so
// stations land one at a time: a station that finds another landing waits its turn. Then the
// branch goes, here and on origin, and the worktree with it. The ticket moves to Done, its landing
// commit written in it; its open rejection is answered by that commit, and so is that of each
// rejected ticket it `--answers` (notes/rejection-comments-2026-12-02.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { landed, takeLease, releaseLease, statusOf } from './claim.mjs';
import { git, tryGit, hasOrigin, catchUp, ensureWorktree, rebase, test as runTests } from './branch.mjs';

export { touchesOnlyUnread } from './branch.mjs';

const TRIES = 5;
const say = (m) => process.stderr.write(`land: ${m}\n`);

// `log` takes each line said along the way (stderr by default).
export async function land(slug, { message, test = 'npm run test', repo = git(process.cwd(), 'rev-parse', '--show-toplevel'), log = say } = {}) {
  const branch = `t/${slug}`;
  if (git(repo, 'rev-parse', '--abbrev-ref', 'HEAD') !== 'main') throw new Error('the main checkout is not on main');
  const wt = ensureWorktree(repo, slug);
  const origin = hasOrigin(repo);
  // One station lands at a time: the lease is held from the first rebase to the push.
  const board = path.join(repo, '.kanban');
  await takeLease(slug, { board, log });
  try {
    return await landHeld();
  } finally {
    releaseLease(slug, { board });
  }

  async function landHeld() {
    for (let i = 0; i < TRIES; i++) {
      // 1. main catches up with origin.
      catchUp(repo);
      const base = git(repo, 'rev-parse', 'main');
      // 2. rebase.
      if (!rebase(wt)) throw new Error(`${branch} does not rebase cleanly onto main`);
      // 3. squash onto the base, the slug in kanban/landed.
      const landedFile = path.join(wt, 'kanban', 'landed');
      const lines = fs.existsSync(landedFile) ? fs.readFileSync(landedFile, 'utf8').split('\n').filter(Boolean) : [];
      if (!lines.includes(slug)) fs.writeFileSync(landedFile, [...lines, slug].map(l => `${l}\n`).join(''));
      // node_modules and rust/cache are a worktree's links, ignored, so never added.
      git(wt, 'add', '-A', '--', '.');
      git(wt, 'reset', '-q', '--soft', git(wt, 'merge-base', 'HEAD', 'main'));
      git(wt, 'commit', '-q', '-F', message);
      // 4. main fast-forwards to it: the merge, here, before anything is pushed.
      if (git(repo, 'rev-parse', 'main') !== base) continue;
      if (!tryGit(repo, 'merge', '-q', '--ff-only', branch)) throw new Error(`main cannot fast-forward to ${branch}: uncommitted edits in the main checkout overlap`);
      // 5. the suite on the merge (the worktree is at it): the first try always, a later one
      // unless what main gained touches nothing a test reads. Red, main goes back.
      if (!runTests(repo, slug, git(repo, 'rev-parse', 'main'), test, log, { always: i === 0 })) {
        git(repo, 'reset', '-q', '--keep', base);
        throw new Error(`tests failed (${test}) on the merge; nothing pushed`);
      }
      // 6. push; refused, main goes back and the loop tries again.
      if (!origin || tryGit(repo, 'push', '-q', 'origin', 'main')) {
        git(repo, 'worktree', 'remove', '--force', wt);
        git(repo, 'branch', '-q', '-D', branch);
        tryGit(repo, 'config', '--remove-section', `branch.${branch}`);
        if (origin) tryGit(repo, 'push', '-q', 'origin', '--delete', branch);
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
  // Only what the user accepted lands.
  const status = statusOf(slug);
  if (status !== 'accepted') {
    say(`${slug} is in ${status ?? 'no list'}, not Accepted: the user accepts a ticket before it lands`);
    process.exit(2);
  }
  try {
    await land(slug, { message: path.resolve(message), ...(opt('--test') ? { test: opt('--test') } : {}) });
  } catch (e) {
    say(e.message);
    process.exit(1);
  }
  // Landed: a failure to note it leaves the landing as it is, and says how to finish.
  const repo = git(process.cwd(), 'rev-parse', '--show-toplevel');
  const commit = git(repo, 'rev-parse', '--short', 'main');
  try {
    landed(slug, { commit, answers });
    say(`${[slug, ...answers].join(', ')}: landed as ${commit}, and in Done`);
  } catch (e) {
    const again = `node kanban/claim.mjs landed ${slug} --commit ${commit}${answers.length ? ` --answers ${answers.join(' ')}` : ''}`;
    say(`landed, but noting it on the board failed (${e.message}): run ${again}`);
    process.exit(3);
  }
}
