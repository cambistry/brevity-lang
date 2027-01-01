#!/usr/bin/env node
// Joins this workstation to the board, or brings it back in step: run from the main checkout,
// any time (npm run board:setup).
//
//   1. fetch origin;
//   2. main catches up with origin/main (fast-forward only);
//   3. .kanban, the kanban branch's worktree: made if missing, tracking origin/kanban;
//   4. .kanban catches up with origin/kanban: a fast-forward, or this station's own commits
//      rebased onto it.
//
// It never discards work: uncommitted changes in the way, a branch that isn't main, a
// rebase that conflicts, each stops it with what to do. Then it says this station's name
// and handle (kanban/station.mjs), and that an open board needs a restart to see the new
// state.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stationName, baseHandle } from './station.mjs';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).toString().trim();
const tryGit = (cwd, ...args) => { try { git(cwd, ...args); return true; } catch { return false; } };
const isAncestor = (cwd, a, b) => tryGit(cwd, 'merge-base', '--is-ancestor', a, b);

export function setup(repo = git(process.cwd(), 'rev-parse', '--show-toplevel'), say = (m) => console.log(m)) {
  const wt = path.join(repo, '.kanban');
  // A worktree's own checkout is no main checkout: .kanban sits beside the main one.
  if (git(repo, 'rev-parse', '--git-common-dir') !== git(repo, 'rev-parse', '--git-dir')) {
    throw new Error('run this from the main checkout, not a worktree');
  }

  // 1. fetch
  git(repo, 'fetch', '-q', 'origin');
  if (!tryGit(repo, 'rev-parse', '--verify', '-q', 'origin/kanban')) {
    throw new Error('origin has no kanban branch: the first workstation makes it with `git worktree add --orphan -b kanban .kanban`');
  }

  // 2. main
  const branch = git(repo, 'rev-parse', '--abbrev-ref', 'HEAD');
  if (branch !== 'main') throw new Error(`the main checkout is on ${branch}, not main: switch to main, then run this again`);
  if (isAncestor(repo, 'origin/main', 'main')) say(isAncestor(repo, 'main', 'origin/main') ? 'main: up to date' : 'main: ahead of origin/main (unpushed commits kept)');
  else if (isAncestor(repo, 'main', 'origin/main')) {
    if (!tryGit(repo, 'merge', '-q', '--ff-only', 'origin/main')) throw new Error('main: cannot catch up with origin/main, uncommitted edits in the main checkout overlap: commit or move them, then run this again');
    say(`main: caught up with origin/main (${git(repo, 'rev-parse', '--short', 'main')})`);
  } else throw new Error('main and origin/main have diverged: rebase or merge main yourself, then run this again');

  // 3. the worktree
  const listed = git(repo, 'worktree', 'list', '--porcelain').split('\n\n')
    .find(w => w.split('\n')[0] === `worktree ${fs.realpathSync(repo)}/.kanban` || w.split('\n')[0] === `worktree ${wt}`);
  if (!listed) {
    if (fs.existsSync(wt)) throw new Error(`${wt} exists but isn't a worktree of this repository: move it aside, then run this again`);
    if (tryGit(repo, 'rev-parse', '--verify', '-q', 'refs/heads/kanban')) git(repo, 'worktree', 'add', '-q', wt, 'kanban');
    else git(repo, 'worktree', 'add', '-q', '--track', '-b', 'kanban', wt, 'origin/kanban');
    say('.kanban: made, on kanban');
  } else if (!/\nbranch refs\/heads\/kanban$/m.test(listed)) {
    throw new Error('.kanban is checked out on another branch than kanban: switch it to kanban, then run this again');
  }
  if (!tryGit(wt, 'rev-parse', '--abbrev-ref', '@{upstream}')) git(wt, 'branch', '-q', '--set-upstream-to', 'origin/kanban');

  // 4. kanban
  if (git(wt, 'status', '--porcelain')) throw new Error('.kanban has uncommitted changes: commit or remove them (git -C .kanban status), then run this again');
  if (isAncestor(wt, 'origin/kanban', 'HEAD')) say(isAncestor(wt, 'HEAD', 'origin/kanban') ? 'kanban: up to date' : 'kanban: ahead of origin/kanban (this station\'s moves, pushed on its next change)');
  else if (isAncestor(wt, 'HEAD', 'origin/kanban')) {
    git(wt, 'merge', '-q', '--ff-only', 'origin/kanban');
    say('kanban: caught up with origin/kanban');
  } else {
    if (!tryGit(wt, 'rebase', '-q', 'origin/kanban')) {
      tryGit(wt, 'rebase', '--abort');
      throw new Error('kanban: this station\'s commits conflict with origin/kanban: rebase .kanban by hand (git -C .kanban rebase origin/kanban)');
    }
    say('kanban: this station\'s commits rebased onto origin/kanban (pushed on its next change)');
  }

  // The name fixed once, in this checkout's config, so no later change of the machine's names
  // changes it.
  const name = stationName({ cwd: repo });
  if (!tryGit(repo, 'config', '--get', 'kanban.station')) git(repo, 'config', 'kanban.station', name);
  say(`station: ${name} (shown as ${baseHandle(name)}; set another with git config kanban.station <name>)`);
  say('an open board shows this once restarted');
}

const MAIN = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (MAIN) {
  try {
    setup();
  } catch (e) {
    console.error(`board setup: ${e.message}`);
    process.exit(1);
  }
}
