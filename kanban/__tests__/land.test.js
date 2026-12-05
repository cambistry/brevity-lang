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

  it('a failing run on the merge pushes nothing, and main goes back', async () => {
    const before = git(repo, 'rev-parse', 'main');
    await expect(land('s', { message, test: 'false', repo, log: () => {} })).rejects.toThrow('tests failed (false) on the merge; nothing pushed');
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog().split('\n')[0]).toBe('src');
    expect(git(repo, 'rev-parse', 'main')).toBe(before);
  });

  it('the suite runs on the merge: main at the squashed branch, before the push', async () => {
    const seen = path.join(root, 'seen');
    await land('s', { message, test: `git -C '${repo}' log -1 --format=%s main > '${seen}'; git -C '${origin}' log -1 --format=%s main >> '${seen}'`, repo, log: () => {} });
    expect(fs.readFileSync(seen, 'utf8')).toBe('Feature: s\nsrc\n');
  });
});

describe('what needs no rerun', () => {
  it('kanban/landed, notes/, memory/ and top-level .md files', () => {
    expect(touchesOnlyUnread(['kanban/landed', 'notes/a.md', 'memory/x.md', 'README.md'])).toBe(true);
    expect(touchesOnlyUnread(['notes/a.md', 'src/parser.js'])).toBe(false);
    expect(touchesOnlyUnread(['__tests__/x/index.md'])).toBe(false);
  });
});

// One station lands at a time: land.mjs takes the landing lease (.kanban/landing, on the kanban
// branch) before it rebases and tests, and gives it back after. A station that finds another's
// lease waits for it; a lease past its time has lapsed and is taken.
describe('the landing lease', () => {
  let otherBoard;
  const lease = (station, until) => `station: ${station}\nticket: x\nsince: 2026-12-01T00:00:00.000Z\nuntil: ${until}\n`;
  const originLease = () => { try { return git(repo, 'show', 'origin/kanban:landing'); } catch { return null; } };

  beforeEach(() => {
    process.env.BREVITY_STATION = 'here';
    process.env.KANBAN_LEASE_POLL = '0.05';
    // The board: a kanban branch on origin, checked out at each station's .kanban.
    git(other, 'checkout', '-q', '--orphan', 'kanban');
    git(other, 'rm', '-rfq', '.');
    commit(other, 'lists/review', '', 'board');
    git(other, 'push', '-q', 'origin', 'kanban');
    git(other, 'checkout', '-q', 'main');
    git(repo, 'fetch', '-q', 'origin');
    git(repo, 'worktree', 'add', '-q', path.join(repo, '.kanban'), 'kanban');
    otherBoard = path.join(other, '.kanban');
    git(other, 'worktree', 'add', '-q', otherBoard, 'kanban');
  });

  afterEach(() => {
    delete process.env.BREVITY_STATION;
    delete process.env.KANBAN_LEASE_POLL;
  });

  it('is held while the station lands, and given back after', async () => {
    const held = path.join(root, 'held');
    await land('s', { message, test: `git -C '${origin}' show kanban:landing > '${held}'`, repo, log: () => {} });
    expect(fs.readFileSync(held, 'utf8')).toMatch(/^station: here\nticket: s\n/);
    git(repo, 'fetch', '-q', 'origin');
    expect(originLease()).toBe(null);
    expect(originLog()).toBe('Feature: s\nsrc\nstart');
  });

  it('is waited for while another station holds it', async () => {
    commit(otherBoard, 'landing', lease('there', '2099-01-01T00:00:00.000Z'), 'landing: x');
    git(otherBoard, 'push', '-q', 'origin', 'kanban');
    const said = [];
    const landing = land('s', { message, test: 'true', repo, log: (m) => said.push(m) });
    await new Promise(r => setTimeout(r, 300));
    expect(said).toEqual(['waiting for the landing lease: there, landing x, until 2099-01-01T00:00:00.000Z']);
    expect(originLog()).toBe('src\nstart');
    git(otherBoard, 'rm', '-q', 'landing');
    git(otherBoard, 'commit', '-qm', 'landing: done x');
    git(otherBoard, 'push', '-q', 'origin', 'kanban');
    await landing;
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog()).toBe('Feature: s\nsrc\nstart');
  });

  // The board app can fetch at the moment the station pulls: a pull that fails once is tried
  // again at the next look.
  it('is waited for through a pull that fails', async () => {
    commit(otherBoard, 'landing', lease('there', '2099-01-01T00:00:00.000Z'), 'landing: x');
    git(otherBoard, 'push', '-q', 'origin', 'kanban');
    const board = path.join(repo, '.kanban');
    const lock = path.join(git(board, 'rev-parse', '--absolute-git-dir'), 'index.lock');
    fs.writeFileSync(lock, '');
    const said = [];
    const landing = land('s', { message, test: 'true', repo, log: (m) => said.push(m) });
    for (let t = 0; t < 200 && !said.includes('the board\'s pull failed; trying again'); t++) await new Promise(r => setTimeout(r, 25));
    expect(said).toContain('the board\'s pull failed; trying again');
    fs.rmSync(lock);
    git(otherBoard, 'rm', '-q', 'landing');
    git(otherBoard, 'commit', '-qm', 'landing: done x');
    git(otherBoard, 'push', '-q', 'origin', 'kanban');
    await landing;
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog()).toBe('Feature: s\nsrc\nstart');
  }, 20000);

  it('is taken when it has lapsed', async () => {
    commit(otherBoard, 'landing', lease('there', '2026-01-01T00:00:00.000Z'), 'landing: x');
    git(otherBoard, 'push', '-q', 'origin', 'kanban');
    const said = [];
    await land('s', { message, test: 'true', repo, log: (m) => said.push(m) });
    expect(said.some(m => m.startsWith('waiting'))).toBe(false);
    git(repo, 'fetch', '-q', 'origin');
    expect(originLog()).toBe('Feature: s\nsrc\nstart');
  });
});
