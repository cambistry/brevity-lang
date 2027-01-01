import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { setup } from '../setup.mjs';

// kanban/setup.mjs joins a workstation to the board, or brings it back in step: main and the
// kanban branch's worktree (.kanban) catch up with origin, and nothing local is discarded.
// Here each workstation is a clone of one bare origin that has both branches.

let root, origin, repo, other, said;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const commit = (cwd, file, text, msg) => {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  fs.writeFileSync(path.join(cwd, file), text);
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-qm', msg);
};
const clone = (dir, name) => {
  git(root, 'clone', '-q', origin, dir);
  git(dir, 'config', 'user.name', name);
  git(dir, 'config', 'user.email', `${name}@t`);
  git(dir, 'config', 'kanban.station', name);
  return dir;
};
const run = () => { said = []; setup(repo, (m) => said.push(m)); return said; };
const kanban = () => path.join(repo, '.kanban');

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kanban-setup-')));
  origin = path.join(root, 'origin.git');
  git(root, 'init', '-q', '--bare', '-b', 'main', origin);
  const seed = path.join(root, 'seed');
  git(root, 'init', '-q', '-b', 'main', seed);
  git(seed, 'config', 'user.name', 't');
  git(seed, 'config', 'user.email', 't@t');
  commit(seed, 'src.txt', 'a\n', 'main');
  git(seed, 'checkout', '-q', '--orphan', 'kanban');
  git(seed, 'rm', '-rqf', '.');
  commit(seed, 'lists/inbox', 'x\n', 'kanban');
  git(seed, 'remote', 'add', 'origin', origin);
  git(seed, 'push', '-q', 'origin', 'main', 'kanban');
  repo = clone(path.join(root, 'repo'), 'here');
  other = clone(path.join(root, 'other'), 'there');
  git(other, 'worktree', 'add', '-q', path.join(other, '.kanban'), 'kanban');
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('joining', () => {
  it('a new workstation gets .kanban on kanban, tracking origin', () => {
    expect(run()).toEqual(['main: up to date', '.kanban: made, on kanban', 'kanban: up to date',
      'station: here (shown as here; set another with git config kanban.station <name>)', 'an open board shows this once restarted']);
    expect(fs.readFileSync(path.join(kanban(), 'lists', 'inbox'), 'utf8')).toBe('x\n');
    expect(git(kanban(), 'rev-parse', '--abbrev-ref', '@{upstream}')).toBe('origin/kanban');
  });

  // Its name fixed once: a later change of the machine's names (a network's hostname) leaves it.
  it("a workstation with no station name configured has the one it's known by written to its config", () => {
    git(repo, 'config', '--unset', 'kanban.station');
    const before = process.env.BREVITY_STATION;
    process.env.BREVITY_STATION = 'by-env';
    try {
      expect(run()).toContain('station: by-env (shown as byenv; set another with git config kanban.station <name>)');
    } finally {
      if (before === undefined) delete process.env.BREVITY_STATION; else process.env.BREVITY_STATION = before;
    }
    expect(git(repo, 'config', '--get', 'kanban.station')).toBe('by-env');
  });

  it('run again, it changes nothing', () => {
    run();
    expect(run().slice(0, 2)).toEqual(['main: up to date', 'kanban: up to date']);
  });
});

describe('catching up', () => {
  beforeEach(() => {
    run();
    commit(other, 'src.txt', 'b\n', 'main moved');
    git(other, 'push', '-q', 'origin', 'main');
    commit(path.join(other, '.kanban'), 'lists/inbox', 'x\ny\n', 'order');
    git(path.join(other, '.kanban'), 'push', '-q', 'origin', 'kanban');
  });

  it('main and kanban fast-forward to origin', () => {
    expect(run().slice(0, 2)).toEqual([`main: caught up with origin/main (${git(repo, 'rev-parse', '--short', 'origin/main')})`, 'kanban: caught up with origin/kanban']);
    expect(fs.readFileSync(path.join(kanban(), 'lists', 'inbox'), 'utf8')).toBe('x\ny\n');
  });

  it('this station\'s own kanban commits are rebased onto origin\'s', () => {
    commit(kanban(), 'lists/todo', 'z\n', 'mine');
    expect(run()[1]).toBe('kanban: this station\'s commits rebased onto origin/kanban (pushed on its next change)');
    expect(git(kanban(), 'log', '--format=%s', '-3').split('\n')).toEqual(['mine', 'order', 'kanban']);
  });
});

describe('it never discards work', () => {
  it('uncommitted changes in .kanban stop it', () => {
    run();
    fs.writeFileSync(path.join(kanban(), 'lists', 'inbox'), 'edited\n');
    expect(() => run()).toThrow('.kanban has uncommitted changes: commit or remove them (git -C .kanban status), then run this again');
    expect(fs.readFileSync(path.join(kanban(), 'lists', 'inbox'), 'utf8')).toBe('edited\n');
  });

  it('uncommitted edits in the way of main stop it', () => {
    commit(other, 'src.txt', 'b\n', 'main moved');
    git(other, 'push', '-q', 'origin', 'main');
    fs.writeFileSync(path.join(repo, 'src.txt'), 'mine\n');
    expect(() => run()).toThrow('main: cannot catch up with origin/main, uncommitted edits in the main checkout overlap');
    expect(fs.readFileSync(path.join(repo, 'src.txt'), 'utf8')).toBe('mine\n');
  });

  it('a main checkout off main stops it', () => {
    git(repo, 'checkout', '-q', '-b', 'side');
    expect(() => run()).toThrow('the main checkout is on side, not main');
  });
});
