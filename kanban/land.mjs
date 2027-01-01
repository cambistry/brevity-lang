#!/usr/bin/env node
// Lands an Accepted ticket's branch on main, from the main checkout:
//
//   node kanban/land.mjs <slug> --message <file> [--test "<command>"] [--answers <slug>…]
//
// The ticket's work is on t/<slug>: in .worktrees/<slug>, or, from another station, on origin,
// where kanban/review.mjs pushed it (a worktree is made from it). The branch is taken as origin
// has it, over a stale one here; one here with commits origin's hasn't stops the landing. Each try:
//   1. main catches up with origin/main (fast-forward only; it stops over the user's
//      uncommitted edits, which it never touches);
//   2. the branch rebases onto main, locally; one that doesn't apply cleanly stops, for its
//      conflicts to be resolved on the branch and the landing run again;
//   3. the test command runs on the rebased branch, in the worktree (default `npm run test`):
//      always on the first try, and on a later one unless what main gained since touches only
//      what no test reads (kanban/landed, notes/, memory/, top-level *.md). Red, nothing lands;
//   4. green, the branch is squashed onto the commit it was rebased on (never onto `main` by
//      name), the slug appended to kanban/landed, with the message given, and main fast-forwards
//      to it;
//   5. main is pushed. A push refused (another station landed first) puts main back and goes
//      round again from 1.
// It all happens under a landing claim on the ticket (kanban/claim.mjs), taken first: the one
// landing slot, so stations land one at a time. A station that finds another's landing claim
// lands nothing (exit 2) and goes on to other work; one quiet 30 minutes is taken over. A
// conflict or a red run keeps the claim, for the station to settle the branch and land it again;
// the landing's note (`claim.mjs landed`) removes it. Then the branch goes, here and on origin, and the worktree with it. The ticket moves to Done, its landing
// commit written in it; its open rejection is answered by that commit, and so is that of each
// rejected ticket it `--answers` (notes/rejection-comments-2026-12-02.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { landed, take, touch, statusOf } from './claim.mjs';
import { git, tryGit, hasOrigin, mainBase, bringUp, notBroughtUp, ensureWorktree, rebase, conflictNote, test as runTests } from './branch.mjs';

export { touchesOnlyUnread } from './branch.mjs';

const TRIES = 5;
const say = (m) => process.stderr.write(`land: ${m}\n`);

// `log` takes each line said along the way (stderr by default).
export async function land(slug, { message, test = 'npm run test', repo = git(process.cwd(), 'rev-parse', '--show-toplevel'), log = say } = {}) {
  const branch = `t/${slug}`;
  const origin = hasOrigin(repo);
  // With no origin, the landing is main here, which takes the main checkout on main.
  if (!origin && git(repo, 'rev-parse', '--abbrev-ref', 'HEAD') !== 'main') throw new Error('the main checkout is not on main');
  const wt = ensureWorktree(repo, slug);
  // One station lands at a time: its landing claim holds the slot from the first rebase on.
  const board = path.join(repo, '.kanban');
  const slot = take(slug, 'land', { board, log });
  if (!slot.ok) throw Object.assign(new Error(`${slot.by} is landing ${slot.ticket}: the landing slot is taken`), { taken: true });
  // The branch as origin has it: a ticket in Review or Accepted is any station's, and the user or
  // another station may have pushed to it. A landing this station resumes keeps its own, its
  // conflicts settled here.
  if (origin && !slot.resumed) takeOrigin(wt, branch);
  return landHeld();

  // Origin's branch taken over a stale one here. Work here that origin hasn't (a commit no patch
  // there matches) is never dropped, nor drops origin's: the landing stops for it.
  function takeOrigin(wt, branch) {
    const theirs = `refs/remotes/origin/${branch}`;
    if (!tryGit(repo, 'fetch', '-q', 'origin', `+${branch}:${theirs}`)) return;
    if (git(wt, 'rev-parse', 'HEAD') === git(repo, 'rev-parse', theirs)) return;
    const mine = git(wt, 'cherry', theirs, 'HEAD', 'main').split('\n').filter(l => l.startsWith('+'));
    if (mine.length) throw new Error(`${branch} here has commits origin's hasn't: push them (kanban/review.mjs) or drop them, and land it again`);
    git(wt, 'reset', '-q', '--keep', theirs);
  }

  async function landHeld() {
    for (let i = 0; i < TRIES; i++) {
      if (i > 0) touch(slug, { board });
      // 1. origin's main, fetched (mainBase).
      const base = mainBase(repo);
      // 2. rebase.
      const conflict = rebase(wt, base);
      if (conflict) throw new Error(`${branch} does not rebase cleanly onto main: ${conflictNote(wt, conflict)} (land.mjs ${slug})`);
      // 3. test the rebased branch: the first try always, a later one unless main gained
      // something a test reads.
      if (!runTests(repo, slug, base, test, log, { always: i === 0 })) throw new Error(`tests failed (${test}); nothing landed`);
      // 4. squash onto the base, the slug in kanban/landed, and main fast-forwards to it.
      const landedFile = path.join(wt, 'kanban', 'landed');
      const lines = fs.existsSync(landedFile) ? fs.readFileSync(landedFile, 'utf8').split('\n').filter(Boolean) : [];
      if (!lines.includes(slug)) fs.writeFileSync(landedFile, [...lines, slug].map(l => `${l}\n`).join(''));
      // node_modules and rust/cache are a worktree's links, ignored, so never added.
      git(wt, 'add', '-A', '--', '.');
      git(wt, 'reset', '-q', '--soft', git(wt, 'merge-base', 'HEAD', base));
      git(wt, 'commit', '-q', '-F', message);
      // 5. with an origin, the commit pushed as origin's main, and the main checkout's brought up
      // to it when it can be (bringUp): its uncommitted edits stop nothing. Refused (another
      // station landed first), the loop goes round again. With none, main here fast-forwards.
      if (!origin && !tryGit(repo, 'merge', '-q', '--ff-only', branch)) throw new Error(`main cannot fast-forward to ${branch}: uncommitted edits in the main checkout overlap`);
      if (!origin || tryGit(repo, 'push', '-q', 'origin', `${branch}:main`)) {
        if (origin) {
          git(repo, 'fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main');
          if (!bringUp(repo)) log(`main here is not brought up to origin's: ${notBroughtUp(repo)}`);
        }
        git(repo, 'worktree', 'remove', '--force', wt);
        git(repo, 'branch', '-q', '-D', branch);
        tryGit(repo, 'config', '--remove-section', `branch.${branch}`);
        if (origin) tryGit(repo, 'push', '-q', 'origin', '--delete', branch);
        log(`landed ${git(repo, 'log', '-1', '--format=%h %s', origin ? 'refs/remotes/origin/main' : 'main')}`);
        return true;
      }
      log('the push was refused: another station landed first; trying again');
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
    process.exit(e.taken ? 2 : 1);
  }
  // Landed: a failure to note it leaves the landing as it is, and says how to finish.
  const repo = git(process.cwd(), 'rev-parse', '--show-toplevel');
  const commit = git(repo, 'rev-parse', '--short', hasOrigin(repo) ? 'refs/remotes/origin/main' : 'main');
  try {
    landed(slug, { commit, answers });
    say(`${[slug, ...answers].join(', ')}: landed as ${commit}, and in Done`);
  } catch (e) {
    const again = `node kanban/claim.mjs landed ${slug} --commit ${commit}${answers.length ? ` --answers ${answers.join(' ')}` : ''}`;
    say(`landed, but noting it on the board failed (${e.message}): run ${again}`);
    process.exit(3);
  }
}
