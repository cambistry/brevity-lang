import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ready } from '../review.mjs';
import { refresh } from '../refresh.mjs';
import { testsFor } from '../branch.mjs';

// kanban/review.mjs readies a ticket's branch for review: rebased onto main as origin has it,
// tested, and pushed, so it can be reviewed. kanban/refresh.mjs keeps each one in Review current
// with main, from any station: taken as origin has it, rebased when main moves, retested unless
// what main gained touches nothing a test reads, and pushed again. Here a station's main checkout is a clone of a bare origin, another
// clone lands on main, and the "test" command counts its runs.

let root, origin, repo, other, wt, ran;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const commit = (cwd, file, text, msg) => {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  fs.writeFileSync(path.join(cwd, file), text);
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-qm', msg);
};
const runs = () => (fs.existsSync(ran) ? fs.readFileSync(ran, 'utf8').length : 0);
const counting = () => `printf x >> '${ran}'`;
// Another station lands `file` on main.
const landsOnMain = (file, text = 'n\n') => {
  git(other, 'pull', '-q', '--rebase', 'origin', 'main');
  commit(other, file, text, `other: ${file}`);
  git(other, 'push', '-q', 'origin', 'main');
};
const branchLog = () => { git(repo, 'fetch', '-q', 'origin'); return git(repo, 'log', '--format=%s', 'origin/t/s'); };
const quiet = { log: () => {} };

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kanban-review-')));
  origin = path.join(root, 'origin.git');
  ran = path.join(root, 'ran');
  git(root, 'init', '-q', '--bare', '-b', 'main', origin);
  const seed = path.join(root, 'seed');
  git(root, 'init', '-q', '-b', 'main', seed);
  git(seed, 'config', 'user.name', 't');
  git(seed, 'config', 'user.email', 't@t');
  commit(seed, 'src.txt', 'a\n', 'src');
  git(seed, 'remote', 'add', 'origin', origin);
  git(seed, 'push', '-q', 'origin', 'main');
  for (const name of ['repo', 'other']) {
    git(root, 'clone', '-q', origin, path.join(root, name));
    git(path.join(root, name), 'config', 'user.name', name);
    git(path.join(root, name), 'config', 'user.email', `${name}@t`);
  }
  repo = path.join(root, 'repo');
  other = path.join(root, 'other');
  wt = path.join(repo, '.worktrees', 's');
  git(repo, 'worktree', 'add', '-q', wt, '-b', 't/s', 'main');
  commit(wt, 'src.txt', 'b\n', 'WIP: s');
  // The ticket in Review, as the board has it.
  fs.mkdirSync(path.join(repo, '.kanban', 'lists'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.kanban', 'lists', 'review'), 's\n');
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('readying a branch for review', () => {
  it('rebases it onto main as origin has it, tests it, and pushes it', () => {
    landsOnMain('lib/x.js');
    ready('s', { test: counting(), repo, ...quiet });
    expect(branchLog()).toBe('WIP: s\nother: lib/x.js\nsrc');
    expect(runs()).toBe(1);
    expect(fs.existsSync(wt)).toBe(true);
  });

  it('a branch that does not rebase cleanly is left as it was, and nothing is pushed', () => {
    landsOnMain('src.txt', 'c\n');
    const before = git(wt, 'rev-parse', 'HEAD');
    expect(() => ready('s', { test: counting(), repo, ...quiet })).toThrow('t/s does not rebase cleanly onto main');
    expect(git(wt, 'rev-parse', 'HEAD')).toBe(before);
    expect(runs()).toBe(0);
    expect(() => branchLog()).toThrow();
  });

  it('failing tests push nothing', () => {
    expect(() => ready('s', { test: 'false', repo, ...quiet })).toThrow('tests failed (false); not ready for review');
    expect(() => branchLog()).toThrow();
  });

  it('uncommitted changes are refused', () => {
    fs.writeFileSync(path.join(wt, 'src.txt'), 'dirty\n');
    expect(() => ready('s', { test: counting(), repo, ...quiet })).toThrow('.worktrees/s has uncommitted changes: commit them on t/s first');
  });
});

// The full suite, or only a component's tests when all a branch changes is in it.
describe('the tests a branch needs', () => {
  it('one changing only the board takes the board\'s tests alone', () => {
    expect(testsFor(['kanban/claim.mjs', 'kanban/bv/view.bv', 'notes/n.md'], 'npm run test')).toBe('npm run test:board');
  });

  it('one changing the board and anything a test reads beside it takes the full suite', () => {
    expect(testsFor(['kanban/claim.mjs', 'lib/x.js'], 'npm run test')).toBe('npm run test');
    expect(testsFor(['kanban/claim.mjs', 'opre/file.mjs'], 'npm run test')).toBe('npm run test');
  });

  it('one changing nothing a test reads takes none', () => {
    expect(testsFor(['notes/n.md', 'memory/m.md', 'README.md'], 'npm run test')).toBe(null);
  });

  it('a branch changing nothing a test reads is readied with no run', () => {
    git(wt, 'reset', '-q', '--hard', 'main');
    commit(wt, 'notes/n.md', 'n\n', 'WIP: s');
    ready('s', { test: counting(), repo, ...quiet });
    expect(runs()).toBe(0);
    expect(branchLog()).toBe('WIP: s\nsrc');
  });
});

describe('refreshing the tickets in Review', () => {
  beforeEach(() => ready('s', { test: counting(), repo, ...quiet }));

  it('one current with main is left as it is', () => {
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({ s: 'current' });
    expect(runs()).toBe(1);
  });

  it('when main gains only notes, it is rebased and pushed with no rerun', () => {
    landsOnMain('notes/n.md');
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({ s: 'refreshed' });
    expect(branchLog()).toBe('WIP: s\nother: notes/n.md\nsrc');
    expect(runs()).toBe(1);
  });

  it('when main gains code, it is rebased, tested again and pushed', () => {
    landsOnMain('lib/x.js');
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({ s: 'refreshed' });
    expect(branchLog()).toBe('WIP: s\nother: lib/x.js\nsrc');
    expect(runs()).toBe(2);
  });

  // A ticket in Review belongs to no station.
  it('any station refreshes it: one with no worktree makes one, and removes it after', () => {
    landsOnMain('lib/x.js');
    fs.mkdirSync(path.join(other, '.kanban', 'lists'), { recursive: true });
    fs.writeFileSync(path.join(other, '.kanban', 'lists', 'review'), 's\n');
    expect(refresh({ test: counting(), repo: other, ...quiet })).toEqual({ s: 'refreshed' });
    expect(branchLog()).toBe('WIP: s\nother: lib/x.js\nsrc');
    expect(fs.existsSync(path.join(other, '.worktrees', 's'))).toBe(false);
    expect(git(other, 'branch', '--list', 't/s')).toBe('');
  });

  it('a station takes the branch as origin has it, after another refreshed it', () => {
    landsOnMain('lib/x.js');
    fs.mkdirSync(path.join(other, '.kanban', 'lists'), { recursive: true });
    fs.writeFileSync(path.join(other, '.kanban', 'lists', 'review'), 's\n');
    refresh({ test: counting(), repo: other, ...quiet });
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({ s: 'current' });
    expect(git(wt, 'log', '--format=%s')).toBe('WIP: s\nother: lib/x.js\nsrc');
  });

  it('one that does not rebase cleanly is said, and left as it was', () => {
    landsOnMain('src.txt', 'c\n');
    const before = git(wt, 'rev-parse', 'HEAD');
    const said = [];
    expect(refresh({ test: counting(), repo, log: (m) => said.push(m) })).toEqual({ s: 'conflict' });
    expect(said).toEqual(['s: t/s does not rebase cleanly onto main']);
    expect(git(wt, 'rev-parse', 'HEAD')).toBe(before);
  });
});
