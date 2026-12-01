import { jest } from '@jest/globals';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

// Carrying a card with space: kanban/board.mjs imported from a copy in a scratch
// tree, driven by its own key handler. A drop's write waits in the board's queue
// behind `git fetch`; a gate held at the head of that queue stands in for a slow
// fetch, so each case can change the disk, or press keys, before the write lands.
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');
const RIGHT = '\x1b[C';
const LEFT = '\x1b[D';
const DOWN = '\x1b[B';
const ENTER = '\r';

let root, kanban, lists, board, stop, open;

const write = (file, text) => fs.writeFileSync(file, text);
const ticket = (slug, title) =>
  write(path.join(root, '.kanban', 'tickets', `${slug}.md`), `---\ncreated: 2026-11-29\n---\n# ${title}\n`);
const list = (status, ...slugs) => write(path.join(lists, status), slugs.map(s => `${s}\n`).join(''));
const onDisk = (status) => fs.readFileSync(path.join(lists, status), 'utf8').trim().split('\n')
  .map(l => path.basename(l, '.md'));
const shown = () => ({ inbox: board.members('inbox'), todo: board.members('todo') });
const keys = (...ks) => ks.forEach(k => board.onKey(k));
const cursor = () => board.selected().slug;

// The board's queue held until open() is called: a fetch that hasn't answered.
function hold() {
  return new Promise(held => board.enqueue(() => new Promise(resolve => { open = resolve; held(); })));
}
const settled = () => board.enqueue(() => {});

// Makes a change on disk and resolves once the board has reloaded it. A watch can miss a change
// made in its first moments (FSEvents starts late on macOS, the later when other suites load the
// machine), and the board's watch starts just before each test: the change is made again every
// 250 ms until the board sees it, for up to 4 s.
async function reloadedAfter(change, seen) {
  for (let t = 0; t < 400; t++) {
    if (t % 25 === 0) change();
    await new Promise(r => setTimeout(r, 10));
    if (seen()) return;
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
  write(path.join(kanban, 'columns'), 'inbox Inbox\ntodo To Do\n');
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

describe('a dropped card stays where it was dropped', () => {
  it('while its write waits, through a reload from disk', async () => {
    await hold();
    keys(' ', RIGHT, ' ');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['a', 'c'] });
    await reloadedAfter(() => ticket('b', 'B, retitled'), () => board.S.tickets.get('b').title === 'B, retitled');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['a', 'c'] });
    open();
    await settled();
    expect(onDisk('todo')).toEqual(['a', 'c']);
    expect(onDisk('inbox')).toEqual(['b']);
  });

  it('and the cursor stays where it was moved after the drop', async () => {
    await hold();
    keys(' ', RIGHT, ' ', DOWN);
    expect(cursor()).toBe('c');
    open();
    await settled();
    expect(cursor()).toBe('c');
  });

  it('two drops in a row both land', async () => {
    await hold();
    keys(' ', RIGHT, ' ', LEFT, ' ', RIGHT, ' ');
    expect(shown()).toEqual({ inbox: [], todo: ['b', 'a', 'c'] });
    open();
    await settled();
    expect(shown()).toEqual({ inbox: [], todo: ['b', 'a', 'c'] });
    expect(onDisk('todo')).toEqual(['b', 'a', 'c']);
  });
});

describe('drops made while the writes wait', () => {
  it('land as they would one at a time', async () => {
    list('inbox', 'a', 'b', 'c');
    list('todo');
    board.reload();
    await hold();
    keys(DOWN, ' ', DOWN, ' ');             // [a, c, b]
    keys(' ', '\x1b[A', '\x1b[A', ' ');     // [b, a, c]
    keys(DOWN, ' ', DOWN, ' ');             // [b, c, a]
    expect(board.members('inbox')).toEqual(['b', 'c', 'a']);
    open();
    await settled();
    expect(board.members('inbox')).toEqual(['b', 'c', 'a']);
    expect(onDisk('inbox')).toEqual(['b', 'c', 'a']);
  });
});

describe('a carried card stays where it is carried', () => {
  it('when an earlier drop is written', async () => {
    await hold();
    keys(' ', RIGHT, ' ', LEFT, ' ', RIGHT);
    expect(shown()).toEqual({ inbox: [], todo: ['b', 'a', 'c'] });
    open();
    await settled();
    expect(shown()).toEqual({ inbox: [], todo: ['b', 'a', 'c'] });
    keys(' ');
    await settled();
    expect(onDisk('todo')).toEqual(['b', 'a', 'c']);
  });

  it('when the lists change on disk', async () => {
    keys(' ', RIGHT);
    await reloadedAfter(() => { list('todo', 'c'); ticket('b', 'B, retitled'); }, () => board.S.tickets.get('b').title === 'B, retitled');
    expect(shown()).toEqual({ inbox: ['b'], todo: ['a', 'c'] });
    keys(' ');
    await settled();
    expect(onDisk('todo')).toEqual(['a', 'c']);
  });

  it('and esc puts it back where it was picked up', async () => {
    keys(' ', RIGHT, '\x1b');
    expect(shown()).toEqual({ inbox: ['a', 'b'], todo: ['c'] });
    expect(cursor()).toBe('a');
  });
});

describe('a drop never shows a reader the ticket in no list', () => {
  it('at each list the board replaces', async () => {
    const homes = [];
    const rename = fs.renameSync;
    const spy = jest.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      rename(from, to);
      if (path.dirname(to) === lists) homes.push(['inbox', 'todo'].filter(s => onDisk(s).includes('a')));
    });
    try {
      keys(' ', RIGHT, ' ');
      await settled();
    } finally {
      spy.mockRestore();
    }
    expect(homes).toEqual([['inbox', 'todo'], ['todo']]);
  });
});

describe('enter drops a grabbed card', () => {
  it('where it is, as space does, and opens no ticket', async () => {
    keys(' ', RIGHT, ENTER);
    expect(board.S.grab).toBe(null);
    expect(board.S.peek).toBeFalsy();
    await settled();
    expect(onDisk('todo')).toEqual(['a', 'c']);
    expect(onDisk('inbox')).toEqual(['b']);
  });
});
