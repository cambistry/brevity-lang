import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

// Tickets live on the kanban branch, in .kanban/tickets/, open and finished alike, and a
// ticket's column comes only from the lists, one slug per line: kanban/board.mjs imported from
// a copy in a scratch tree, driven by its own key handler.
// A terminal colour or style code, stripped to read a rendered line as text.
const SGR = new RegExp(`${String.fromCharCode(27)}\\[[\\d;]*m`, 'g');
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');
const RIGHT = '\x1b[C';

let root, kanban, tickets, lists, board, stop;

const write = (file, text) => fs.writeFileSync(file, text);
const ticket = (slug, title) => write(path.join(tickets, `${slug}.md`), `---\ncreated: 2026-11-30\n---\n# ${title}\n`);
const linesOf = (status) => fs.readFileSync(path.join(lists, status), 'utf8').trim().split('\n');
const keys = (...ks) => ks.forEach(k => board.onKey(k));
const settled = () => board.enqueue(() => {});
const git = (...args) => execFileSync('git', args, { cwd: path.join(root, '.kanban') }).toString().trim();

beforeEach(async () => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-tickets-')));
  kanban = path.join(root, 'kanban');
  tickets = path.join(root, '.kanban', 'tickets');
  lists = path.join(root, '.kanban', 'lists');
  for (const dir of [kanban, tickets, lists]) fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(BOARD, path.join(kanban, 'board.mjs'));
  fs.copyFileSync(path.join(path.dirname(BOARD), 'station.mjs'), path.join(kanban, 'station.mjs'));
  fs.copyFileSync(path.join(path.dirname(BOARD), 'rejections.mjs'), path.join(kanban, 'rejections.mjs'));
  write(path.join(root, '.kanban', 'columns'), 'active Active\nreview Review\ninbox Inbox\n');
  ticket('a', 'A');
  ticket('r', 'R');
  write(path.join(lists, 'active'), 'a\n');
  write(path.join(lists, 'review'), 'r\n');
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'lists');

  board = await import(pathToFileURL(path.join(kanban, 'board.mjs')).href);
  board.reload();
  stop = board.onDiskChange(board.refreshBoard);
});

afterEach(async () => {
  stop();
  await settled();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('a ticket\'s column is its list', () => {
  it('a drop moves no file', async () => {
    keys('m', 'r', ' ');
    await settled();
    expect(fs.readdirSync(tickets).sort()).toEqual(['a.md', 'r.md']);
    expect(linesOf('review')).toEqual(['a', 'r']);
  });

});

// A ticket in no list is unfiled: it shows in a column of its own at the far right, there only
// while one is. The board never files it itself; a drop into a list does, and nothing is put
// back.
describe('an unfiled ticket', () => {
  it('is in the unfiled column, at the far right, and in no list file', async () => {
    ticket('n', 'N');
    board.reload();
    expect(board.members('(unfiled)')).toEqual(['n']);
    expect(board.boardColumns().map(c => c.slug)).toEqual(['active', 'review', 'inbox', '(unfiled)']);
    keys('m', 'r', ' ');
    await settled();
    expect(fs.readdirSync(lists).sort()).toEqual(['active', 'review']);
    expect(board.members('inbox')).toEqual([]);
  });

  it('with none, there is no unfiled column', () => {
    expect(board.boardColumns().map(c => c.slug)).toEqual(['active', 'review', 'inbox']);
  });

  it('is filed by a drop into a column, and the column goes', async () => {
    ticket('n', 'N');
    board.reload();
    keys(RIGHT, RIGHT, RIGHT, 'm', 'i', ' ');
    await settled();
    expect(linesOf('inbox')).toEqual(['n']);
    expect(board.boardColumns().map(c => c.slug)).toEqual(['active', 'review', 'inbox']);
  });

  it('takes no card carried into it: a carried card passes over it', () => {
    ticket('n', 'N');
    board.reload();
    keys(RIGHT, RIGHT, 'n', 'X', '\r');
    keys(' ', RIGHT, ' ');
    expect(board.members('active')).toEqual(['x', 'a']);
    expect(board.members('(unfiled)')).toEqual(['n']);
  });
});

// Left and right wrap: from the last column to the first and back, for the cursor and for a
// carried card.
describe('left and right wrap around the board', () => {
  const LEFT = String.fromCharCode(27) + '[D';

  it('the cursor, from the first column to the last and back', () => {
    keys(LEFT);
    expect(board.boardColumns()[board.S.col].slug).toBe('inbox');
    keys(RIGHT);
    expect(board.boardColumns()[board.S.col].slug).toBe('active');
  });

  it('a carried card, from the first column to the last', () => {
    keys(' ', LEFT, ' ');
    expect(board.members('inbox')).toEqual(['a']);
    expect(board.members('active')).toEqual([]);
  });

  it('a list written as paths reads as slugs, and is written back as slugs', async () => {
    write(path.join(lists, 'review'), 'kanban/finished/r.md\n');
    write(path.join(lists, 'active'), 'kanban/tickets/a.md\n');
    board.reload();
    expect(board.members('review')).toEqual(['r']);
    keys('m', 'r', ' ');
    await settled();
    expect(linesOf('review')).toEqual(['a', 'r']);
  });

  it('a new ticket is a file in tickets/, committed with its list', async () => {
    keys(RIGHT, RIGHT, 'n', 'N', 'e', 'w', '\r');
    await settled();
    expect(fs.existsSync(path.join(tickets, 'new.md'))).toBe(true);
    expect(linesOf('inbox')).toEqual(['new']);
    expect(git('status', '--short')).toBe('');
    expect(git('log', '-1', '--format=%s')).toBe('tickets');
  });
});

// `d` on the board (full or split) deletes the selected ticket after a y/n confirm, as the
// ticket view does: its file and its list line, committed.
describe('d on the board', () => {
  it('deletes the selected ticket on y', async () => {
    keys('d');
    expect(board.S.confirm).toEqual({ slug: 'a' });
    keys('y');
    await settled();
    expect(fs.readdirSync(tickets)).toEqual(['r.md']);
    expect(fs.readFileSync(path.join(lists, 'active'), 'utf8')).toBe('');
    expect(git('status', '--short')).toBe('');
  });

  it('keeps it on anything else', async () => {
    keys('d', 'n');
    await settled();
    expect(board.S.confirm).toBe(null);
    expect(fs.readdirSync(tickets).sort()).toEqual(['a.md', 'r.md']);
    expect(linesOf('active')).toEqual(['a']);
  });
});

describe('the split view names the selected ticket\'s date and file', () => {
  it('after its title, each after a ·', () => {
    keys(RIGHT);
    const plain = board.splitPane(60, 10).map(l => l.replace(SGR, '').trimEnd());
    expect(plain[1]).toBe(' R · 2026-11-30 · r.md');
  });

  it('with a blank line before the body', () => {
    keys(RIGHT);
    const plain = board.splitPane(60, 10).map(l => l.replace(SGR, '').trimEnd());
    expect(plain.slice(2, 4)).toEqual(['', ' (no description)']);
  });

  it('cut to the width, not wrapped', () => {
    keys(RIGHT);
    const plain = board.splitPane(12, 10).map(l => l.replace(SGR, ''));
    expect(plain[1]).toBe(' R · 2026-1…');
    expect(plain[2]).not.toContain('r.md');
  });
});
