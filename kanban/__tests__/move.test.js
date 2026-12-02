import { jest } from '@jest/globals';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

// Moving a card by typing its column's name (`m`): kanban/board.mjs imported from a copy
// in a scratch tree, driven by its own key handler.
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');
const RIGHT = '\x1b[C';
const LEFT = '\x1b[D';
const DOWN = '\x1b[B';

let root, kanban, lists, board, stop, open;

const write = (file, text) => fs.writeFileSync(file, text);
const ticket = (slug, title) =>
  write(path.join(root, '.kanban', 'tickets', `${slug}.md`), `---\ncreated: 2026-11-29\n---\n# ${title}\n`);
const list = (status, ...slugs) => write(path.join(lists, status), slugs.map(s => `${s}\n`).join(''));
const onDisk = (status) => fs.readFileSync(path.join(lists, status), 'utf8').trim().split('\n')
  .map(l => path.basename(l, '.md'));
const shown = () => Object.fromEntries(['inbox', 'todo', 'review', 'ready'].map(c => [c, board.members(c)]));
const keys = (...ks) => ks.forEach(k => board.onKey(k));
const cursor = () => board.selected().slug;

// The board's queue held until open() is called: a fetch that hasn't answered.
function hold() {
  return new Promise(held => board.enqueue(() => new Promise(resolve => { open = resolve; held(); })));
}
const settled = () => board.enqueue(() => {});

// Resolves once the board has reloaded after a change on disk.
async function reloadedWhen(seen) {
  for (let t = 0; t < 100; t++) {
    if (seen()) return;
    await new Promise(r => setTimeout(r, 10));
  }
  throw new Error('the board did not reload');
}

beforeEach(async () => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-drop-')));
  kanban = path.join(root, 'kanban');
  lists = path.join(root, '.kanban', 'lists');
  fs.mkdirSync(path.join(root, '.kanban', 'tickets'), { recursive: true });
  fs.mkdirSync(kanban, { recursive: true });
  fs.mkdirSync(lists, { recursive: true });
  fs.copyFileSync(BOARD, path.join(kanban, 'board.mjs'));
  fs.copyFileSync(path.join(path.dirname(BOARD), 'station.mjs'), path.join(kanban, 'station.mjs'));
  fs.copyFileSync(path.join(path.dirname(BOARD), 'rejections.mjs'), path.join(kanban, 'rejections.mjs'));
  write(path.join(kanban, 'columns'), 'inbox Inbox\ntodo To Do\nreview Review\nready Ready\n');
  ticket('a', 'A');
  ticket('b', 'B');
  ticket('c', 'C');
  list('inbox', 'a', 'b');
  list('todo', 'c');
  const git = (...args) => execFileSync('git', args, { cwd: path.join(root, '.kanban') });
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'lists');

  board = await import(pathToFileURL(path.join(kanban, 'board.mjs')).href);
  board.reload();
  stop = board.onDiskChange(board.refreshBoard);
});

afterEach(async () => {
  if (open) open();
  open = null;
  stop();
  await settled();
  fs.rmSync(root, { recursive: true, force: true });
});

const BACKSPACE = '\x7f';
const ESCAPE = '\x1b';
const ENTER = '\r';

describe('m moves the selected card to the column typed', () => {
  it('to the top of the column, selected, as each key is typed', () => {
    keys('m', 't');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['a', 'c'], review: [], ready: [] });
    expect(cursor()).toBe('a');
  });

  it('the first column, alphabetically, whose name starts with what is typed', () => {
    keys('m', 'r');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['c'], review: [], ready: ['a'] });
    keys('e', 'v');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['c'], review: ['a'], ready: [] });
  });

  it('ignoring case, by name or by slug', () => {
    keys('m', 'T', 'o', ' ', 'D');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['a', 'c'], review: [], ready: [] });
    keys(ESCAPE, 'm', 't', 'o', 'd');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['a', 'c'], review: [], ready: [] });
  });

  it('a key no column starts with leaves it where it is', () => {
    keys('m', 't', 'x');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['a', 'c'], review: [], ready: [] });
    keys('o');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['a', 'c'], review: [], ready: [] });
  });

  it('backspace to nothing puts it back where it was', () => {
    keys('m', 't', BACKSPACE);
    expect(shown()).toEqual({ inbox: ['a', 'b'], todo: ['c'], review: [], ready: [] });
    expect(cursor()).toBe('a');
  });

  it('esc puts it back where it was', () => {
    keys('m', 'r', 'e', 'v', ESCAPE);
    expect(shown()).toEqual({ inbox: ['a', 'b'], todo: ['c'], review: [], ready: [] });
    expect(board.S.grab).toBe(null);
  });

  it('enter drops it there', async () => {
    keys('m', 't', ENTER);
    expect(board.S.grab).toBe(null);
    await settled();
    expect(onDisk('todo')).toEqual(['a', 'c']);
    expect(onDisk('inbox')).toEqual(['b']);
  });

  it('space drops it there', async () => {
    keys('m', 't', ' ');
    expect(board.S.grab).toBe(null);
    await settled();
    expect(onDisk('todo')).toEqual(['a', 'c']);
    expect(onDisk('inbox')).toEqual(['b']);
  });
});

describe('j jumps to the first card of the column typed', () => {
  it('as each key is typed, moving no card', () => {
    keys(DOWN, 'j', 't');
    expect(cursor()).toBe('c');
    keys('o', ' ', 'd');
    expect(cursor()).toBe('c');
    expect(shown()).toEqual({ inbox: ['a', 'b'], todo: ['c'], review: [], ready: [] });
  });

  it('the first column, alphabetically, whose name or slug starts with it, ignoring case', () => {
    keys('j', 'I');
    expect(cursor()).toBe('a');
    expect(board.S.col).toBe(0);
    keys(ESCAPE, 'j', 'r');
    expect(board.boardColumns()[board.S.col].slug).toBe('ready');
  });

  it('to the top of the column, wherever its cursor was', () => {
    keys(DOWN);
    expect(cursor()).toBe('b');
    keys('j', 'i');
    expect(cursor()).toBe('a');
  });

  it('a key no column starts with leaves the cursor where it is', () => {
    keys('j', 't', 'x');
    expect(cursor()).toBe('c');
    expect(board.S.message).toBe('no column starts with "tx"');
  });

  it('enter or space stays there', () => {
    keys('j', 't', ENTER);
    expect(board.S.jumping).toBe(null);
    expect(cursor()).toBe('c');
    keys('j', 'i', ' ');
    expect(board.S.jumping).toBe(null);
    expect(cursor()).toBe('a');
    expect(board.S.grab).toBe(null);
  });

  it('esc, or backspace to nothing, goes back to where it was', () => {
    keys(DOWN, 'j', 't', ESCAPE);
    expect(board.S.jumping).toBe(null);
    expect(cursor()).toBe('b');
    keys('j', 't', BACKSPACE);
    expect(cursor()).toBe('b');
    keys(ENTER);
    expect(cursor()).toBe('b');
  });

  it('a carried card goes with it, dropped by enter in the column typed', async () => {
    keys(' ', 'j', 't');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['a', 'c'], review: [], ready: [] });
    keys(ENTER);
    expect(board.S.grab).toBe(null);
    await settled();
    expect(onDisk('todo')).toEqual(['a', 'c']);
  });

  it('and esc cancels the carry', () => {
    keys(' ', RIGHT, 'j', 'r', 'e', ESCAPE);
    expect(board.S.grab).toBe(null);
    expect(shown()).toEqual({ inbox: ['a', 'b'], todo: ['c'], review: [], ready: [] });
  });
});

describe('j and k move no cursor', () => {
  it('k does nothing, and j starts a jump', () => {
    keys(DOWN, 'k');
    expect(cursor()).toBe('b');
    keys('j');
    expect(cursor()).toBe('b');
    expect(board.S.jumping).not.toBe(null);
  });
});

describe('[ and ] go to the top and bottom of a column', () => {
  it('as Home and End do, and g and G are no keys', () => {
    keys(']');
    expect(cursor()).toBe('b');
    keys('[');
    expect(cursor()).toBe('a');
    keys('G');
    expect(cursor()).toBe('a');
    keys(DOWN, 'g');
    expect(cursor()).toBe('b');
  });

  it('carrying a card to them', () => {
    keys(' ', ']');
    expect(shown()).toEqual({ inbox: ['b', 'a'], todo: ['c'], review: [], ready: [] });
    keys('[');
    expect(shown()).toEqual({ inbox: ['a', 'b'], todo: ['c'], review: [], ready: [] });
  });
});

describe('{ and } go to the leftmost and rightmost columns', () => {
  it('moving the cursor', () => {
    keys('}');
    expect(board.boardColumns()[board.S.col].slug).toBe('ready');
    keys('{');
    expect(cursor()).toBe('a');
  });

  it('carrying a card', () => {
    keys(' ', '}');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['c'], review: [], ready: ['a'] });
    keys('{');
    expect(shown()).toEqual({ inbox: ['a', 'b'], todo: ['c'], review: [], ready: [] });
    keys('}', ' ');
    expect(board.S.grab).toBe(null);
    expect(cursor()).toBe('a');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['c'], review: [], ready: ['a'] });
  });

  it('a card is carried to the rightmost column it can be filed in, left of the unfiled', () => {
    ticket('d', 'D');
    board.reload();
    expect(board.boardColumns().at(-1).slug).toBe('(unfiled)');
    keys('}');
    expect(cursor()).toBe('d');
    keys('{', ' ', '}');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['c'], review: [], ready: ['a'] });
  });
});
