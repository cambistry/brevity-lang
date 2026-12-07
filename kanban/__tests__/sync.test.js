import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

// kanban/board.mjs's sync, against repositories of its own: an origin, the board's .kanban
// cloned from it, and another station's clone. An edit of the board's not yet committed is
// carried over the rebase in git's autostash; one that comes back conflicting is settled, and a
// tree left unmerged is said, never rebased over (kanban/bv/__tests__/sync.test.js, the bv board's).
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-sync-')));
const origin = path.join(root, 'origin.git');
const kanban = path.join(root, '.kanban');
const other = path.join(root, 'other');
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();
const write = (dir, file, text) => fs.writeFileSync(path.join(dir, file), text);
const read = (file) => fs.readFileSync(path.join(kanban, file), 'utf8');
// Another station's change, pushed.
const there = (file, text) => {
  git(other, 'pull', '-q', '--rebase');
  write(other, file, text);
  git(other, 'commit', '-q', '-am', 'order');
  git(other, 'push', '-q', 'origin', 'kanban');
};
let board;

beforeAll(async () => {
  git(root, 'init', '-q', '--bare', '-b', 'kanban', origin);
  git(root, 'clone', '-q', origin, kanban);
  git(kanban, 'checkout', '-q', '-b', 'kanban');
  for (const d of ['lists', 'tickets']) fs.mkdirSync(path.join(kanban, d));
  write(kanban, 'columns', 'inbox Inbox\nreview Review\n');
  write(kanban, 'lists/review', 'beta\ngamma\n');
  write(kanban, 'tickets/beta.md', '# Beta\n');
  write(kanban, 'tickets/gamma.md', '# Gamma\n');
  git(kanban, 'add', '-A');
  git(kanban, 'commit', '-q', '-m', 'seed');
  git(kanban, 'push', '-q', '-u', 'origin', 'kanban');
  git(kanban, 'config', 'user.name', 't');
  git(kanban, 'config', 'user.email', 't@t');
  git(root, 'clone', '-q', '-b', 'kanban', origin, other);
  const at = path.join(root, 'kanban');
  fs.mkdirSync(at);
  for (const f of ['board.mjs', 'station.mjs', 'rejections.mjs']) fs.copyFileSync(path.join(path.dirname(BOARD), f), path.join(at, f));
  board = await import(pathToFileURL(path.join(at, 'board.mjs')).href);
  board.reload();
});

afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('the board\'s sync, over an edit not committed', () => {
  it('a list edited here and there is merged card by card: what this edit took out stays out, what it put in goes in', async () => {
    write(kanban, 'lists/review', 'delta\nbeta\n');
    there('lists/review', 'epsilon\nbeta\ngamma\n');
    const stashes = git(kanban, 'stash', 'list');
    await board.enqueue(() => board.integrate());
    expect([read('lists/review'), git(kanban, 'diff', '--name-only', '--diff-filter=U'), git(kanban, 'stash', 'list'), git(kanban, 'rev-parse', 'HEAD')])
      .toEqual(['delta\nepsilon\nbeta\n', '', stashes, git(other, 'rev-parse', 'HEAD')]);
  });

  it('a ticket\'s text edited here and there: origin\'s kept, this one\'s left in the stash, and the board says so', async () => {
    write(kanban, 'tickets/beta.md', '# Beta, here\n');
    there('tickets/beta.md', '# Beta, there\n');
    board.poll();
    await board.enqueue(() => {});
    expect(board.S.message).toMatch(/^sync: origin's kept, this edit in git stash [0-9a-f]{7}: tickets\/beta\.md$/);
    const kept = board.S.message.match(/git stash ([0-9a-f]{7})/)[1];
    expect([read('tickets/beta.md'), git(kanban, 'diff', '--name-only', '--diff-filter=U'), git(kanban, 'show', `${kept}:tickets/beta.md`)])
      .toEqual(['# Beta, there\n', '', '# Beta, here']);
  });

  it('a path left unmerged is said, and never rebased over', async () => {
    const blob = git(kanban, 'hash-object', '-w', 'tickets/gamma.md');
    execFileSync('git', ['update-index', '--index-info'], { cwd: kanban, input: `0 ${'0'.repeat(40)}\ttickets/gamma.md\n100644 ${blob} 2\ttickets/gamma.md\n100644 ${blob} 3\ttickets/gamma.md\n` });
    there('lists/review', 'delta\nepsilon\n');
    const head = git(kanban, 'rev-parse', 'HEAD');
    await expect(board.integrate()).rejects.toThrow('unmerged in .kanban: tickets/gamma.md; resolve them');
    expect(git(kanban, 'rev-parse', 'HEAD')).toBe(head);
  });
});
