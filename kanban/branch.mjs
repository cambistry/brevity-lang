// A ticket's branch, t/<slug>, worked in .worktrees/<slug>: the steps kanban/review.mjs,
// kanban/refresh.mjs and kanban/land.mjs share. Each runs from the main checkout (`repo`).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

export const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).toString().trim();
export const tryGit = (cwd, ...args) => { try { git(cwd, ...args); return true; } catch { return false; } };

// Paths no test reads: a commit touching only these needs no rerun.
const UNREAD = /^(kanban\/landed|notes\/.*|memory\/.*|[^/]+\.md)$/;
export const touchesOnlyUnread = (files) => files.every(f => UNREAD.test(f));

// Components whose tests stand apart from the full suite's: a branch touching only one of them
// (and what no test reads) needs only its tests. The compiler's tests read plover/ (the file and
// dir services), so it is no component of its own.
const COMPONENTS = [{ name: 'the board', paths: /^kanban\//, test: 'npm run test:board' }];

// The tests a branch changing `files` needs: a component's own when they're all in it, and
// otherwise `command` (the full suite); null when it changes nothing a test reads.
export function testsFor(files, command) {
  const read = files.filter(f => !UNREAD.test(f));
  if (read.length === 0) return null;
  const component = COMPONENTS.find(c => read.every(f => c.paths.test(f)));
  return component ? component.test : command;
}

// The lighter tests a refresh of a ticket in Review runs (.claude/commands/work.md), for a branch
// changing `files`; null when it changes nothing a test reads. The board's alone for a branch in
// kanban/ only. Otherwise the js project as a smoke test; the erlang, rust and browser projects
// whole when the branch changes their own code (the browser's: the page's, and the front end it
// shares with the rest, src/compile_ast.js), or else the test files it changes; plover's when it
// changes plover/ or its tests; and the board's as well when it changes kanban/. Landing runs the
// full suite, which runs the board's (`npm run test`).
export function refreshTestsFor(files) {
  const read = files.filter(f => !UNREAD.test(f));
  if (read.length === 0) return null;
  const rest = read.filter(f => !f.startsWith('kanban/'));
  const runs = [];
  if (rest.length) {
    runs.push('npm run -s test:js');
    const tests = rest.filter(f => /^__tests__\/.*\.test\.js$/.test(f) && !f.startsWith('__tests__/plover/'));
    const only = tests.length ? ` -- --passWithNoTests '--testPathPattern=(${tests.map(f => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$'` : null;
    const own = { erlang: f => f.startsWith('src/codegen/erlang/'), rust: f => f.startsWith('src/codegen/rust/'),
      browser: f => f.startsWith('src/codegen/browser/') || f === 'src/compile_ast.js' };
    for (const target of ['erlang', 'rust', 'browser']) {
      if (rest.some(own[target])) runs.push(`npm run -s test:${target}`);
      else if (only) runs.push(`npm run -s test:${target}${only}`);
    }
    if (rest.some(f => f.startsWith('plover/') || f.startsWith('__tests__/plover/'))) runs.push('npm run -s test:plover');
  }
  if (rest.length < read.length) runs.push('npm run -s test:board');
  return runs.join(' && ');
}

export const hasOrigin = (repo) => git(repo, 'remote').split('\n').includes('origin');
export const worktreeOf = (repo, slug) => path.join(repo, '.worktrees', slug);

// main up to origin's: fast-forward only, never over the user's uncommitted edits.
export function catchUp(repo) {
  if (git(repo, 'rev-parse', '--abbrev-ref', 'HEAD') !== 'main') throw new Error('the main checkout is not on main');
  if (!hasOrigin(repo)) return;
  git(repo, 'fetch', '-q', 'origin', 'main');
  if (tryGit(repo, 'merge-base', '--is-ancestor', 'origin/main', 'main')) return;
  if (!tryGit(repo, 'merge-base', '--is-ancestor', 'main', 'origin/main')) throw new Error('main and origin/main have diverged');
  if (!tryGit(repo, 'merge', '-q', '--ff-only', 'origin/main')) throw new Error('main cannot catch up with origin/main: uncommitted edits in the main checkout overlap');
}

// The ticket's worktree: as it is, or made from its pushed branch (another station's), with the
// shared caches linked and the cargo workspaces cloned, as .claude/commands/work.md sets one up.
export function ensureWorktree(repo, slug) {
  const wt = worktreeOf(repo, slug);
  if (fs.existsSync(wt)) return wt;
  const branch = `t/${slug}`;
  if (!hasOrigin(repo) || !tryGit(repo, 'fetch', '-q', 'origin', `+${branch}:refs/remotes/origin/${branch}`)) throw new Error(`no worktree .worktrees/${slug}, and no ${branch} on origin`);
  if (tryGit(repo, 'rev-parse', '--verify', '-q', `refs/heads/${branch}`)) git(repo, 'worktree', 'add', '-q', wt, branch);
  else git(repo, 'worktree', 'add', '-q', '-b', branch, wt, `origin/${branch}`);
  if (fs.existsSync(path.join(repo, 'node_modules'))) fs.symlinkSync('../../node_modules', path.join(wt, 'node_modules'));
  if (fs.existsSync(path.join(repo, 'rust', 'cache'))) fs.symlinkSync('../../../rust/cache', path.join(wt, 'rust', 'cache'));
  const rust = path.join(repo, 'rust');
  for (const w of fs.existsSync(rust) ? fs.readdirSync(rust).filter(n => /^w\d+$/.test(n)) : []) spawnSync('cp', ['-cR', path.join(rust, w), path.join(wt, 'rust')]);
  if (fs.existsSync(path.join(rust, 'src', 'main.rs'))) fs.copyFileSync(path.join(rust, 'src', 'main.rs'), path.join(wt, 'rust', 'src', 'main.rs'));
  return wt;
}

// The ticket branches origin has, by slug.
export function originBranches(repo) {
  if (!hasOrigin(repo)) return new Set();
  const refs = git(repo, 'ls-remote', '--heads', 'origin', 'refs/heads/t/*').split('\n').filter(Boolean);
  return new Set(refs.map(l => l.split('\t')[1].replace('refs/heads/t/', '')));
}

// The branch here as origin has it: a ticket in Review is any station's to rebase, so origin's
// is the one to go on from. Its worktree is clean: what it holds was pushed.
export function takeOrigin(repo, slug) {
  const branch = `t/${slug}`;
  git(repo, 'fetch', '-q', 'origin', `+${branch}:refs/remotes/origin/${branch}`);
  const wt = worktreeOf(repo, slug);
  if (git(wt, 'rev-parse', 'HEAD') !== git(repo, 'rev-parse', `origin/${branch}`)) git(wt, 'reset', '-q', '--keep', `origin/${branch}`);
}

// A worktree made for one step, gone after it: its branch here, and what was kept of it.
export function dropWorktree(repo, slug) {
  const branch = `t/${slug}`;
  tryGit(repo, 'worktree', 'remove', '--force', worktreeOf(repo, slug));
  tryGit(repo, 'branch', '-q', '-D', branch);
  tryGit(repo, 'config', '--remove-section', `branch.${branch}`);
}

// The branch rebased onto main: false (the rebase undone) when it doesn't apply cleanly.
export function rebase(wt) {
  if (tryGit(wt, 'rebase', '-q', 'main')) return true;
  tryGit(wt, 'rebase', '--abort');
  return false;
}

// The commit of main the branch last passed its tests on, kept in the repository's config.
const testedKey = (slug) => `branch.t/${slug}.brevityTested`;
export const testedOn = (repo, slug) => { try { return git(repo, 'config', '--get', testedKey(slug)); } catch { return null; } };
export const markTested = (repo, slug, base) => git(repo, 'config', testedKey(slug), base);

// The branch's tests run in the worktree, unless it passed on a main whose later commits touch
// only what no test reads (`always`: it runs). They are the test command (the full suite), or
// only a component's when what the branch changes on `base` is all in it (testsFor): main's own
// commits passed theirs before they landed, so what the branch changes is what needs testing
// again. True when they ran or needed no run and passed; false when they failed.
// `choose` picks the tests for the files the branch changes (default: testsFor, `command` the full suite).
export function test(repo, slug, base, command, log, { always = false, choose = (files) => testsFor(files, command) } = {}) {
  const wt = worktreeOf(repo, slug);
  const tested = always ? null : testedOn(repo, slug);
  const gained = tested && tryGit(repo, 'cat-file', '-e', tested) ? git(repo, 'diff', '--name-only', tested, base).split('\n').filter(Boolean) : null;
  if (gained && touchesOnlyUnread(gained)) {
    log(`main gained only ${gained.join(', ') || 'nothing'} since ${slug} was tested: no rerun`);
    return true;
  }
  const tests = choose(git(wt, 'diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean));
  if (tests === null) {
    log(`${slug} changes nothing a test reads: no run`);
    markTested(repo, slug, base);
    return true;
  }
  const component = COMPONENTS.find(c => c.test === tests);
  if (tests !== command && component) log(`${slug} changes only ${component.name}: its tests alone`);
  command = tests;
  log(`testing ${slug}: ${command}`);
  const r = spawnSync(command, { cwd: wt, shell: true, stdio: 'inherit' });
  if (r.status !== 0) return false;
  markTested(repo, slug, base);
  return true;
}

// The branch on origin, as it is here: a rebase rewrites it, so the push replaces what origin
// has, but only what this station last saw there.
export function pushBranch(repo, slug) {
  if (!hasOrigin(repo)) return;
  git(repo, 'push', '-q', '--force-with-lease', 'origin', `t/${slug}`);
}
