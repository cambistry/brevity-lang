import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { land, touchesOnlyUnread } from '../land.mjs';

// kanban/land.mjs lands an Accepted ticket's branch: rebase, test, squash onto the base with the
// slug in kanban/landed, fast-forward main and push. A push refused (another station landed first)
// is tried again, and the tests rerun only when what main gained touches something a test reads.
// Here a station's main checkout is a clone of a bare origin; the "test" command counts its
// runs, and can push to origin itself, landing another station's commit mid-landing.

let root, origin, repo, other, ran, message;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const commit = (cwd, file, text, msg) => {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  fs.writeFileSync(path.join(cwd, file), text);
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-qm', msg);
};
const runs = () => (fs.existsSync(ran) ? fs.readFileSync(ran, 'utf8').length : 0);
// A test command that counts its runs and, on its first, lands `file` on origin from another clone.
const testThatLands = (file) => `printf x >> '${ran}'; [ "$(wc -c < '${ran}')" -gt 1 ] || (cd '${other}' && git pull -q --rebase origin main && mkdir -p "$(dirname '${file}')" && echo n > '${file}' && git add -A && git commit -qm other && git push -q origin main)`;

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kanban-land-')));
  origin = path.join(root, 'origin.git');
  ran = path.join(root, 'ran');
  message = path.join(root, 'message');
  fs.writeFileSync(message, 'Feature: s\n');
  git(root, 'init', '-q', '--bare', '-b', 'main', origin);
  const seed = path.join(root, 'seed');
  git(root, 'init', '-q', '-b', 'main', seed);
  git(seed, 'config', 'user.name', 't');
  git(seed, 'config', 'user.email', 't@t');
  commit(seed, 'kanban/landed', 'old\n', 'start');
  commit(seed, 'src.txt', 'a\n', 'src');
  git(seed, 'remote', 'add', 'origin', origin);
  git(seed, 'push', '-q', 'origin', 'main');
  for (const [name, dir] of [['repo', 'repo'], ['other', 'other']]) {
    git(root, 'clone', '-q', origin, path.join(root, dir));
    git(path.join(root, dir), 'config', 'user.name', name);
    git(path.join(root, dir), 'config', 'user.email', `${name}@t`);
  }
  repo = path.join(root, 'repo');
  other = path.join(root, 'other');
  git(repo, 'worktree', 'add', '-q', path.join(repo, '.worktrees', 's'), '-b', 't/s', 'main');
  commit(path.join(repo, '.worktrees', 's'), 'src.txt', 'b\n', 'WIP: s');
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const originLog = () => git(repo, 'log', '--format=%s', 'origin/main');
const originFile = (f) => git(repo, 'show', `origin/main:${f}`);

describe('landing', () => {
  it('squashes onto main with the slug in kanban/landed, pushes, and removes the worktree', async () => {
    await land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} });
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n').slice(0, 2)).toEqual(['Feature: s', 'src']);
    expect(originFile('kanban/landed')).toBe('old\ns');
    expect(originFile('src.txt')).toBe('b');
    expect(runs()).toBe(1);
    expect(fs.existsSync(path.join(repo, '.worktrees', 's'))).toBe(false);
  });

  it('a push refused after another station landed notes is tried again without a rerun', async () => {
    await land('s', { message, test: testThatLands('notes/n.md'), repo, log: () => {} });
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n').slice(0, 3)).toEqual(['Feature: s', 'other', 'src']);
    expect(runs()).toBe(1);
  });

  it('a push refused after another station landed code reruns the tests', async () => {
    await land('s', { message, test: testThatLands('lib/x.js'), repo, log: () => {} });
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n').slice(0, 3)).toEqual(['Feature: s', 'other', 'src']);
    expect(runs()).toBe(2);
  });

  // Landing an Accepted ticket: its branch, pushed for review, is the one landed, and it goes
  // from origin once landed.
  it('a branch reviewed from origin lands, and goes from origin after', async () => {
    git(repo, 'push', '-q', 'origin', 't/s');
    await land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} });
    git(repo, 'fetch', '-q', '--prune', 'origin');
    expect(originFile('src.txt')).toBe('b');
    expect(git(repo, 'branch', '-r')).not.toContain('origin/t/s');
  });

  it('a branch with no worktree here is landed from origin', async () => {
    git(repo, 'push', '-q', 'origin', 't/s');
    git(repo, 'worktree', 'remove', '--force', path.join(repo, '.worktrees', 's'));
    git(repo, 'branch', '-q', '-D', 't/s');
    await land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} });
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n').slice(0, 2)).toEqual(['Feature: s', 'src']);
    expect(originFile('src.txt')).toBe('b');
    expect(runs()).toBe(1);
    expect(fs.existsSync(path.join(repo, '.worktrees', 's'))).toBe(false);
  });

  // A ticket in Review or Accepted is any station's: the user or another station may push to it.
  it('a branch pushed to after this station\'s worktree was made lands as origin has it', async () => {
    git(repo, 'push', '-q', 'origin', 't/s');
    git(other, 'fetch', '-q', 'origin', 't/s:t/s');
    git(other, 'checkout', '-q', 't/s');
    commit(other, 'notes/n.md', 'decided\n', 'Decision: s');
    git(other, 'push', '-q', 'origin', 't/s');
    git(other, 'checkout', '-q', 'main');
    await land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} });
    git(repo, 'fetch', '-q', 'origin');
    expect(originFile('notes/n.md')).toBe('decided');
    expect(originFile('src.txt')).toBe('b');
  });

  it('one with commits here origin\'s hasn\'t stops, dropping neither', async () => {
    git(repo, 'push', '-q', 'origin', 't/s');
    commit(path.join(repo, '.worktrees', 's'), 'more.txt', 'm\n', 'more: s');
    const before = git(repo, 'rev-parse', 'main');
    await expect(land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} }))
      .rejects.toThrow("t/s here has commits origin's hasn't: push them (kanban/review.mjs) or drop them, and land it again");
    expect(git(repo, 'rev-parse', 'main')).toBe(before);
    expect(git(path.join(repo, '.worktrees', 's'), 'log', '-1', '--format=%s')).toBe('more: s');
  });

  // Merge trouble is never blocked (.claude/commands/work.md): the user's uncommitted edits in
  // the main checkout stop nothing, and are left as they are.
  it('lands on origin when the main checkout has edits the landing touches, its edits left', async () => {
    fs.writeFileSync(path.join(repo, 'src.txt'), 'mine\n');
    const before = git(repo, 'rev-parse', 'main');
    const said = [];
    await land('s', { message, test: `printf x >> '${ran}'`, repo, log: (m) => said.push(m) });
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n').slice(0, 2)).toEqual(['Feature: s', 'src']);
    expect(originFile('src.txt')).toBe('b');
    expect(git(repo, 'rev-parse', 'main')).toBe(before);
    expect(fs.readFileSync(path.join(repo, 'src.txt'), 'utf8')).toBe('mine\n');
    expect(said).toContain("main here is not brought up to origin's: the main checkout has uncommitted edits the landing touches");
  });

  // Main here with a commit origin's hasn't (a note not yet pushed) has diverged from origin's
  // once the landing is pushed: said so, not as edits.
  it('lands on origin when main here has a commit origin\'s hasn\'t, saying main has diverged', async () => {
    commit(repo, 'notes/mine.md', 'a note\n', 'Notes: mine');
    const before = git(repo, 'rev-parse', 'main');
    const said = [];
    await land('s', { message, test: `printf x >> '${ran}'`, repo, log: (m) => said.push(m) });
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n')[0]).toBe('Feature: s');
    expect(git(repo, 'rev-parse', 'main')).toBe(before);
    expect(said).toContain("main here is not brought up to origin's: main here has diverged from origin's, 1 ahead and 1 behind: rebase it on origin's");
  });

  it('lands with the main checkout off main', async () => {
    git(repo, 'checkout', '-q', '-b', 'elsewhere');
    await land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} });
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n')[0]).toBe('Feature: s');
  });

  it('brings the main checkout\'s main up to what landed', async () => {
    await land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} });
    expect(git(repo, 'log', '-1', '--format=%s', 'main')).toBe('Feature: s');
  });

  it('a conflict with main is left mid-rebase, its files named, nothing landed; resolved, it lands', async () => {
    git(other, 'pull', '-q', '--rebase', 'origin', 'main');
    commit(other, 'src.txt', 'c\n', 'other');
    git(other, 'push', '-q', 'origin', 'main');
    const wt = path.join(repo, '.worktrees', 's');
    await expect(land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} })).rejects.toThrow(`t/s does not rebase cleanly onto main: in conflict, mid-rebase in ${wt}: src.txt.`);
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n')[0]).toBe('other');
    expect(runs()).toBe(0);
    fs.writeFileSync(path.join(wt, 'src.txt'), 'cb\n');
    git(wt, 'add', 'src.txt');
    execFileSync('git', ['rebase', '--continue'], { cwd: wt, stdio: 'ignore', env: { ...process.env, GIT_EDITOR: 'true' } });
    await land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} });
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n').slice(0, 2)).toEqual(['Feature: s', 'other']);
    expect(originFile('src.txt')).toBe('cb');
  });

  it('a failing test lands nothing', async () => {
    const before = git(repo, 'rev-parse', 'main');
    await expect(land('s', { message, test: 'false', repo, log: () => {} })).rejects.toThrow('tests failed (false); nothing landed');
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n')[0]).toBe('src');
    expect(git(repo, 'rev-parse', 'main')).toBe(before);
  });

  it('the suite runs on the rebased branch, before the squash onto main', async () => {
    const seen = path.join(root, 'seen');
    await land('s', { message, test: `git -C '${repo}' log -1 --format=%s t/s > '${seen}'; git -C '${repo}' log -1 --format=%s main >> '${seen}'`, repo, log: () => {} });
    expect(fs.readFileSync(seen, 'utf8')).toBe('WIP: s\nsrc\n');
  });
});

describe('what needs no rerun', () => {
  it('kanban/landed, notes/, memory/ and top-level .md files', () => {
    expect(touchesOnlyUnread(['kanban/landed', 'notes/a.md', 'memory/x.md', 'README.md'])).toBe(true);
    expect(touchesOnlyUnread(['notes/a.md', 'src/parser.js'])).toBe(false);
    expect(touchesOnlyUnread(['__tests__/x/index.md'])).toBe(false);
  });
});

// One station lands at a time: land.mjs claims the ticket to land it (.kanban/claims/<slug>,
// `work: land`, on the kanban branch) before it rebases and tests. A landing claim on any
// Accepted ticket holds the one landing slot: another station's lands nothing. One quiet 30
// minutes is taken over. The landing's note (claim.mjs landed) removes the claim.
describe('the landing slot', () => {
  let otherBoard;
  const claim = (station, last) => `station: ${station}\nwork: land\nsince: 2026-12-01T00:00:00.000Z\nlast: ${last}\n`;
  const originClaim = (slug) => { try { return git(repo, 'show', `origin/kanban:claims/${slug}`); } catch { return null; } };

  beforeEach(() => {
    process.env.BREVITY_STATION = 'here';
    // The board: a kanban branch on origin, checked out at each station's .kanban.
    git(other, 'checkout', '-q', '--orphan', 'kanban');
    git(other, 'rm', '-rfq', '.');
    commit(other, 'lists/accepted', 's\nx\n', 'board');
    git(other, 'push', '-q', 'origin', 'kanban');
    git(other, 'checkout', '-q', 'main');
    git(repo, 'fetch', '-q', 'origin');
    git(repo, 'worktree', 'add', '-q', path.join(repo, '.kanban'), 'kanban');
    otherBoard = path.join(other, '.kanban');
    git(other, 'worktree', 'add', '-q', otherBoard, 'kanban');
  });

  afterEach(() => {
    delete process.env.BREVITY_STATION;
  });

  it('is claimed before the tests run, and kept for the landing\'s note', async () => {
    const held = path.join(root, 'held');
    await land('s', { message, test: `git -C '${origin}' show kanban:claims/s > '${held}'`, repo, log: () => {} });
    expect(fs.readFileSync(held, 'utf8')).toMatch(/^station: here\n(agent: yes\n)?work: land\n/);
    git(repo, 'fetch', '-q', 'origin');
    expect(originClaim('s')).toMatch(/^station: here\n(agent: yes\n)?work: land\n/);
    expect(originLog()).toBe('Feature: s\nsrc\nstart');
  });

  it('held by another station, lands nothing', async () => {
    commit(otherBoard, 'claims/x', claim('there', new Date().toISOString()), 'land: x');
    git(otherBoard, 'push', '-q', 'origin', 'kanban');
    await expect(land('s', { message, test: `printf x >> '${ran}'`, repo, log: () => {} })).rejects.toThrow('there is landing x: the landing slot is taken');
    expect(runs()).toBe(0);
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog()).toBe('src\nstart');
    expect(originClaim('s')).toBe(null);
  });

  it('is taken over from a station quiet 30 minutes', async () => {
    commit(otherBoard, 'claims/x', claim('there', new Date(Date.now() - 31 * 60000).toISOString()), 'land: x');
    git(otherBoard, 'push', '-q', 'origin', 'kanban');
    const said = [];
    await land('s', { message, test: 'true', repo, log: (m) => said.push(m) });
    expect(said[0]).toMatch(/^taking over x from there, quiet since /);
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog()).toBe('Feature: s\nsrc\nstart');
    expect(originClaim('x')).toBe(null);
    expect(git(repo, 'log', '-1', '--format=%s', 'origin/kanban')).toBe('land: s; take over x');
  });

  it('a claim to work an Accepted ticket, not to land it, holds no slot', async () => {
    commit(otherBoard, 'claims/x', 'station: there\nsince: 2026-12-01T00:00:00.000Z\nlast: 2099-01-01T00:00:00.000Z\n', 'claim: x');
    git(otherBoard, 'push', '-q', 'origin', 'kanban');
    await land('s', { message, test: 'true', repo, log: () => {} });
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog()).toBe('Feature: s\nsrc\nstart');
    expect(git(repo, 'log', '-1', '--format=%s', 'origin/kanban')).toBe('land: s; release x');
  });
});
