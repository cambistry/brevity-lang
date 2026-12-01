import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { land, touchesOnlyUnread } from '../land.mjs';

// kanban/land.mjs lands a ticket's branch: rebase, test, squash onto the base with the slug in
// kanban/landed, fast-forward main and push. A push refused (another station landed first) is
// tried again, and the tests rerun only when what main gained touches something a test reads.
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

  it('a failing test lands nothing', async () => {
    await expect(land('s', { message, test: 'false', repo, log: () => {} })).rejects.toThrow('tests failed (false); nothing landed');
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n')[0]).toBe('src');
  });
});

describe('what needs no rerun', () => {
  it('kanban/landed, notes/, memory/ and top-level .md files', () => {
    expect(touchesOnlyUnread(['kanban/landed', 'notes/a.md', 'memory/x.md', 'README.md'])).toBe(true);
    expect(touchesOnlyUnread(['notes/a.md', 'src/parser.js'])).toBe(false);
    expect(touchesOnlyUnread(['__tests__/x/index.md'])).toBe(false);
  });
});
