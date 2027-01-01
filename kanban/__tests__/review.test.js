import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ready } from '../review.mjs';
import { refresh } from '../refresh.mjs';
import { testsFor, refreshTestsFor } from '../branch.mjs';

// kanban/review.mjs readies a ticket's branch for review: rebased onto main as origin has it,
// tested, and pushed, so it can be reviewed. kanban/refresh.mjs brings one ticket in Review up to
// main, from any station, claimed while it does: taken as origin has it, rebased, retested
// unless what main gained touches nothing a test reads, and pushed again. Here a station's main
// checkout is a clone of a bare origin with the board (a kanban branch) at .kanban, another
// clone lands on main, and the "test" command counts its runs.

let root, origin, repo, other, wt, ran;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const commit = (cwd, file, text, msg) => {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  fs.writeFileSync(path.join(cwd, file), text);
  git(cwd, 'add', '--', file);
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
  // The board, the ticket in Review, at each station's .kanban.
  git(other, 'checkout', '-q', '--orphan', 'kanban');
  git(other, 'rm', '-rfq', '.');
  commit(other, 'lists/review', 's\n', 'board');
  git(other, 'push', '-q', 'origin', 'kanban');
  git(other, 'checkout', '-q', 'main');
  git(repo, 'fetch', '-q', 'origin');
  git(repo, 'worktree', 'add', '-q', path.join(repo, '.kanban'), 'kanban');
  git(other, 'worktree', 'add', '-q', path.join(other, '.kanban'), 'kanban');
  process.env.BREVITY_STATION = 'here';
});

afterEach(() => {
  delete process.env.BREVITY_STATION;
  fs.rmSync(root, { recursive: true, force: true });
});

describe('readying a branch for review', () => {
  it('rebases it onto main as origin has it, tests it, and pushes it', () => {
    landsOnMain('lib/x.js');
    ready('s', { test: counting(), repo, ...quiet });
    expect(branchLog()).toBe('WIP: s\nother: lib/x.js\nsrc');
    expect(runs()).toBe(1);
    expect(fs.existsSync(wt)).toBe(true);
  });

  // Merge trouble is never blocked (.claude/commands/work.md): a conflict is left to resolve.
  it('a branch that does not rebase cleanly is left mid-rebase, its conflicts named; resolved, it is readied', () => {
    landsOnMain('src.txt', 'c\n');
    const note = `t/s does not rebase cleanly onto main: in conflict, mid-rebase in ${wt}: src.txt. Resolve them keeping both sides' intent, git rebase --continue, and run it again`;
    expect(() => ready('s', { test: counting(), repo, ...quiet })).toThrow(note);
    expect(runs()).toBe(0);
    expect(() => branchLog()).toThrow();
    // Run again unresolved, it names them again.
    expect(() => ready('s', { test: counting(), repo, ...quiet })).toThrow(note);
    fs.writeFileSync(path.join(wt, 'src.txt'), 'cb\n');
    git(wt, 'add', 'src.txt');
    execFileSync('git', ['rebase', '--continue'], { cwd: wt, stdio: 'ignore', env: { ...process.env, GIT_EDITOR: 'true' } });
    ready('s', { test: counting(), repo, ...quiet });
    expect(branchLog()).toBe('WIP: s\nother: src.txt\nsrc');
    expect(runs()).toBe(1);
  });

  it('failing tests push nothing', () => {
    expect(() => ready('s', { test: 'false', repo, ...quiet })).toThrow('tests failed (false); not ready for review');
    expect(() => branchLog()).toThrow();
  });

  // Merge trouble is never blocked (.claude/commands/work.md): the user's uncommitted edits in
  // the main checkout, where main can't catch up, stop nothing; they are left as they are.
  it('goes onto main as origin has it when the main checkout can\'t catch up, its edits left', () => {
    landsOnMain('src.txt', 'c\n');
    git(wt, 'reset', '-q', '--hard', 'main');
    commit(wt, 'lib/s.js', 's\n', 'WIP: s');
    fs.writeFileSync(path.join(repo, 'src.txt'), 'mine\n');
    const before = git(repo, 'rev-parse', 'main');
    ready('s', { test: counting(), repo, ...quiet });
    expect(branchLog()).toBe('WIP: s\nother: src.txt\nsrc');
    expect(git(repo, 'rev-parse', 'main')).toBe(before);
    expect(fs.readFileSync(path.join(repo, 'src.txt'), 'utf8')).toBe('mine\n');
  });

  it('brings the main checkout\'s main up to origin\'s when it can', () => {
    landsOnMain('lib/x.js');
    ready('s', { test: counting(), repo, ...quiet });
    expect(git(repo, 'rev-parse', 'main')).toBe(git(repo, 'rev-parse', 'origin/main'));
  });

  it('goes onto main as origin has it when the main checkout is off main', () => {
    landsOnMain('lib/x.js');
    git(repo, 'checkout', '-q', '-b', 'elsewhere');
    ready('s', { test: counting(), repo, ...quiet });
    expect(branchLog()).toBe('WIP: s\nother: lib/x.js\nsrc');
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
    expect(testsFor(['kanban/claim.mjs', 'wire/file.mjs'], 'npm run test')).toBe('npm run test');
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

// A refresh runs lighter tests than the full suite (.claude/commands/work.md): landing runs that.
describe('the tests a refresh runs', () => {
  it('front and js as a smoke test, and the test files the branch changes on erlang and rust', () => {
    expect(refreshTestsFor(['src/parser.js', '__tests__/types/a.test.js', 'notes/n.md'])).toBe(
      "npm run -s test:front && npm run -s test:js && npm run -s test:erlang -- --passWithNoTests '--testPathPattern=(__tests__/types/a\\.test\\.js)$'"
      + " && npm run -s test:rust -- --passWithNoTests '--testPathPattern=(__tests__/types/a\\.test\\.js)$'"
      + " && npm run -s test:browser -- --passWithNoTests '--testPathPattern=(__tests__/types/a\\.test\\.js)$'");
  });

  it('a target\'s whole project when the branch changes its codegen', () => {
    expect(refreshTestsFor(['src/codegen/erlang/x.js'])).toBe('npm run -s test:front && npm run -s test:js && npm run -s test:erlang');
    expect(refreshTestsFor(['src/codegen/rust/x.js', '__tests__/a.test.js'])).toBe(
      "npm run -s test:front && npm run -s test:js && npm run -s test:erlang -- --passWithNoTests '--testPathPattern=(__tests__/a\\.test\\.js)$' && npm run -s test:rust"
      + " && npm run -s test:browser -- --passWithNoTests '--testPathPattern=(__tests__/a\\.test\\.js)$'");
    // The browser's: the page's code, and the front end it shares with the other targets.
    expect(refreshTestsFor(['src/codegen/browser/x.js'])).toBe('npm run -s test:front && npm run -s test:js && npm run -s test:browser');
    expect(refreshTestsFor(['src/compile_ast.js'])).toBe('npm run -s test:front && npm run -s test:js && npm run -s test:browser');
  });

  it('front\'s whenever it runs anything outside kanban/, and a front test on no target', () => {
    expect(refreshTestsFor(['__tests__/front/a.front.test.js'])).toBe('npm run -s test:front && npm run -s test:js');
    expect(refreshTestsFor(['__tests__/front/a.front.test.js', '__tests__/b.test.js'])).toBe(
      "npm run -s test:front && npm run -s test:js && npm run -s test:erlang -- --passWithNoTests '--testPathPattern=(__tests__/b\\.test\\.js)$'"
      + " && npm run -s test:rust -- --passWithNoTests '--testPathPattern=(__tests__/b\\.test\\.js)$'"
      + " && npm run -s test:browser -- --passWithNoTests '--testPathPattern=(__tests__/b\\.test\\.js)$'");
  });

  it('wire\'s when it changes wire/ or its tests, and the board\'s when it changes kanban/', () => {
    expect(refreshTestsFor(['wire/host.mjs', 'kanban/claim.mjs'])).toBe('npm run -s test:front && npm run -s test:js && npm run -s test:wire && npm run -s test:board');
    expect(refreshTestsFor(['kanban/claim.mjs', 'notes/n.md'])).toBe('npm run -s test:board');
    expect(refreshTestsFor(['notes/n.md'])).toBe(null);
  });
});

describe('refreshing a ticket in Review', () => {
  beforeEach(() => ready('s', { test: counting(), repo, ...quiet }));
  const claimOnOrigin = () => { git(repo, 'fetch', '-q', 'origin'); try { return git(repo, 'show', 'origin/kanban:claims/s'); } catch { return null; } };
  // Another ticket in Review, its branch on origin from main as it is.
  const another = (slug) => {
    const at = path.join(repo, '.worktrees', slug);
    git(repo, 'worktree', 'add', '-q', at, '-b', `t/${slug}`, 'main');
    commit(at, `${slug}.txt`, 'x\n', `WIP: ${slug}`);
    git(repo, 'push', '-q', 'origin', `t/${slug}`);
    const board = path.join(repo, '.kanban');
    git(board, 'pull', '-q', '--rebase', 'origin', 'kanban');
    commit(board, 'lists/review', `s\n${slug}\n`, 'order');
    git(board, 'push', '-q', 'origin', 'kanban');
  };

  it('none behind main: nothing to do', () => {
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({});
    expect(runs()).toBe(1);
  });

  it('when main gains only notes, it is rebased and pushed with no rerun', () => {
    landsOnMain('notes/n.md');
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({ slug: 's', result: 'refreshed' });
    expect(branchLog()).toBe('WIP: s\nother: notes/n.md\nsrc');
    expect(runs()).toBe(1);
  });

  it('when main gains code, it is rebased, tested again and pushed, claimed while it is', () => {
    landsOnMain('lib/x.js');
    const held = path.join(root, 'held');
    expect(refresh({ test: `git -C '${origin}' show kanban:claims/s > '${held}'`, repo, ...quiet })).toEqual({ slug: 's', result: 'refreshed' });
    expect(fs.readFileSync(held, 'utf8')).toMatch(/^station: here\n(agent: yes\n)?work: refresh\n/);
    expect(branchLog()).toBe('WIP: s\nother: lib/x.js\nsrc');
    expect(claimOnOrigin()).toBe(null);
  });

  it('one ticket a run: the first in Review behind main', () => {
    another('t');
    landsOnMain('lib/x.js');
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({ slug: 's', result: 'refreshed' });
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({ slug: 't', result: 'refreshed' });
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({});
  });

  it('a ticket another station refreshes is passed over, and refused by name', () => {
    another('t');
    landsOnMain('lib/x.js');
    process.env.BREVITY_STATION = 'there';
    const board = path.join(other, '.kanban');
    git(board, 'pull', '-q', '--rebase', 'origin', 'kanban');
    commit(board, 'claims/s', `station: there\nwork: refresh\nsince: ${new Date().toISOString()}\nlast: ${new Date().toISOString()}\n`, 'refresh: s');
    git(board, 'push', '-q', 'origin', 'kanban');
    process.env.BREVITY_STATION = 'here';
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({ slug: 't', result: 'refreshed' });
    expect(refresh({ slug: 's', test: counting(), repo, ...quiet })).toEqual({ slug: 's', result: 'claimed' });
  });

  // A landing moves main again: a refresh makes way for one.
  const landingClaim = () => {
    const board = path.join(other, '.kanban');
    git(board, 'pull', '-q', '--rebase', 'origin', 'kanban');
    commit(board, 'lists/accepted', 'x\n', 'order');
    commit(board, 'claims/x', `station: there\nwork: land\nsince: ${new Date().toISOString()}\nlast: ${new Date().toISOString()}\n`, 'land: x');
    git(board, 'push', '-q', 'origin', 'kanban');
  };

  it('none starts while a station holds the landing slot', () => {
    landsOnMain('lib/x.js');
    landingClaim();
    expect(refresh({ test: counting(), repo, ...quiet })).toEqual({ slug: 's', result: 'landing' });
    expect(branchLog()).toBe('WIP: s\nsrc');
    expect(claimOnOrigin()).toBe(null);
  });

  it('one whose claim a landing drops stops at its next step, and pushes nothing', () => {
    landsOnMain('lib/x.js');
    const board = path.join(other, '.kanban');
    // The landing claim, taken while the tests run, drops the refresh's.
    const lands = `git -C '${board}' pull -q --rebase origin kanban && git -C '${board}' rm -q claims/s && git -C '${board}' commit -qm 'land: x; drop the refresh of s' && git -C '${board}' push -q origin kanban`;
    const said = [];
    expect(refresh({ test: lands, repo, log: (m) => said.push(m) })).toEqual({ slug: 's', result: 'dropped' });
    expect(said).toContain('s: a landing dropped the refresh: stopped, nothing pushed');
    expect(branchLog()).toBe('WIP: s\nsrc');
    expect(claimOnOrigin()).toBe(null);
  });

  // A ticket in Review belongs to no station.
  it('any station refreshes it: one with no worktree makes one, and removes it after', () => {
    landsOnMain('lib/x.js');
    process.env.BREVITY_STATION = 'there';
    expect(refresh({ test: counting(), repo: other, ...quiet })).toEqual({ slug: 's', result: 'refreshed' });
    expect(branchLog()).toBe('WIP: s\nother: lib/x.js\nsrc');
    expect(fs.existsSync(path.join(other, '.worktrees', 's'))).toBe(false);
    expect(git(other, 'branch', '--list', 't/s')).toBe('');
    expect(claimOnOrigin()).toBe(null);
  });

  it('one that does not rebase cleanly keeps its claim, left mid-rebase; resolved, it is refreshed by name', () => {
    landsOnMain('src.txt', 'c\n');
    const said = [];
    expect(refresh({ test: counting(), repo, log: (m) => said.push(m) })).toEqual({ slug: 's', result: 'conflict' });
    expect(said).toEqual([`s: t/s does not rebase cleanly onto main: in conflict, mid-rebase in ${wt}: src.txt. Resolve them keeping both sides' intent, git rebase --continue, and run it again (refresh.mjs s)`]);
    expect(git(wt, 'diff', '--name-only', '--diff-filter=U')).toBe('src.txt');
    expect(claimOnOrigin()).toMatch(/work: refresh/);
    // Settled: src.txt as both want it, the rebase continued.
    fs.writeFileSync(path.join(wt, 'src.txt'), 'cb\n');
    git(wt, 'add', 'src.txt');
    execFileSync('git', ['rebase', '--continue'], { cwd: wt, stdio: 'ignore', env: { ...process.env, GIT_EDITOR: 'true' } });
    expect(refresh({ slug: 's', test: counting(), repo, ...quiet })).toEqual({ slug: 's', result: 'refreshed' });
    expect(branchLog()).toBe('WIP: s\nother: src.txt\nsrc');
    expect(git(repo, 'show', 'origin/t/s:src.txt')).toBe('cb');
    expect(claimOnOrigin()).toBe(null);
  });
});
