import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

// A list line whose ticket file this checkout doesn't have (one another workstation filed and
// this one hasn't pulled): kept, in place, on every write of the lists, and shown as not found
// here, on the board and by --print.
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');
const RIGHT = '\x1b[C';
const DOWN = '\x1b[B';

let root, kanban, lists, board, stop;

const write = (file, text) => fs.writeFileSync(file, text);
const ticket = (slug, title) =>
  write(path.join(root, '.kanban', 'tickets', `${slug}.md`), `---\ncreated: 2026-11-30\n---\n# ${title}\n`);
const linesOf = (status) => fs.readFileSync(path.join(lists, status), 'utf8').trim().split('\n');
const keys = (...ks) => ks.forEach(k => board.onKey(k));
const settled = () => board.enqueue(() => {});

beforeEach(async () => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-missing-')));
  kanban = path.join(root, 'kanban');
  lists = path.join(root, '.kanban', 'lists');
  fs.mkdirSync(path.join(root, '.kanban', 'tickets'), { recursive: true });
  fs.mkdirSync(kanban, { recursive: true });
  fs.mkdirSync(lists, { recursive: true });
  fs.copyFileSync(BOARD, path.join(kanban, 'board.mjs'));
  fs.copyFileSync(path.join(path.dirname(BOARD), 'station.mjs'), path.join(kanban, 'station.mjs'));
  fs.copyFileSync(path.join(path.dirname(BOARD), 'rejections.mjs'), path.join(kanban, 'rejections.mjs'));
  write(path.join(root, '.kanban', 'columns'), 'active Active\nreview Review\n');
  ticket('a', 'A');
  ticket('r', 'R');
  // `gone` was filed elsewhere: its line is here, its file isn't.
  write(path.join(lists, 'active'), 'a\n');
  write(path.join(lists, 'review'), 'r\ngone\n');
  const git = (...args) => execFileSync('git', args, { cwd: path.join(root, '.kanban') });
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

describe('a list line whose ticket isn\'t in this checkout', () => {
  it('is a card in its place, marked as not found here', () => {
    expect(board.members('review')).toEqual(['r', 'gone']);
    expect(board.S.tickets.get('gone').title).toBe('gone  (not found here: no ticket file in this checkout)');
  });

  it('is kept, in place, when the list is written', async () => {
    // Move `a` to Review, to the top: the list is written with `gone` where it was.
    keys('m', 'r', ' ');
    await settled();
    expect(linesOf('review')).toEqual(['a', 'r', 'gone']);
  });

  it('moves as any card does', async () => {
    keys(RIGHT, DOWN, 'm', 'a', ' ');
    await settled();
    expect(linesOf('active')).toEqual(['gone', 'a']);
    expect(linesOf('review')).toEqual(['r']);
  });

  it('is printed as not found here', () => {
    const out = execFileSync('node', [path.join(kanban, 'board.mjs'), '--print', 'review'], { cwd: root }).toString();
    expect(out).toBe('## Review (review, 2)\n- R  [r]\n- gone  (not found here: no ticket file in this checkout)  [gone]\n\n');
  });
});
