import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

// Where a ticket's file is: kanban/board.mjs imported from a copy in a scratch tree, driven
// by its own key handler. Review keeps finished/, Active keeps tickets/, and Blocked keeps
// the file wherever it is. The split view names the ticket's date and file.
const BOARD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'board.mjs');
const RIGHT = '\x1b[C';

let root, kanban, lists, board, stop;

const write = (file, text) => fs.writeFileSync(file, text);
const ticket = (dir, slug, title) =>
  write(path.join(kanban, dir, `${slug}.md`), `---\ncreated: 2026-11-30\n---\n# ${title}\n`);
const linesOf = (status) => fs.readFileSync(path.join(lists, status), 'utf8').trim().split('\n');
const keys = (...ks) => ks.forEach(k => board.onKey(k));
const settled = () => board.enqueue(() => {});
const isIn = (dir, slug) => fs.existsSync(path.join(kanban, dir, `${slug}.md`));

beforeEach(async () => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-folder-')));
  kanban = path.join(root, 'kanban');
  lists = path.join(root, '.kanban', 'lists');
  for (const dir of ['tickets', 'finished']) fs.mkdirSync(path.join(kanban, dir), { recursive: true });
  fs.mkdirSync(lists, { recursive: true });
  fs.copyFileSync(BOARD, path.join(kanban, 'board.mjs'));
  write(path.join(kanban, 'columns'), 'active Active\nreview Review\nblocked Blocked\n');
  ticket('tickets', 'a', 'A');
  ticket('finished', 'r', 'R');
  write(path.join(lists, 'active'), 'kanban/tickets/a.md\n');
  write(path.join(lists, 'review'), 'kanban/finished/r.md\n');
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

describe('Blocked keeps a ticket\'s file where it is', () => {
  it('a ticket rejected from Review stays in finished/', async () => {
    keys(RIGHT, 'm', 'b', ' ');
    await settled();
    expect(isIn('finished', 'r')).toBe(true);
    expect(isIn('tickets', 'r')).toBe(false);
    expect(linesOf('blocked')).toEqual(['kanban/finished/r.md']);
  });

  it('a ticket parked from Active stays in tickets/', async () => {
    keys('m', 'b', ' ');
    await settled();
    expect(isIn('tickets', 'a')).toBe(true);
    expect(isIn('finished', 'a')).toBe(false);
    expect(linesOf('blocked')).toEqual(['kanban/tickets/a.md']);
  });
});

describe('the split view names the selected ticket\'s date and file', () => {
  it('after its title, each after a ·', () => {
    keys(RIGHT);
    const plain = board.splitPane(60, 10).map(l => l.replace(/\x1b\[\d+m/g, '').trimEnd());
    expect(plain[1]).toBe(' R · 2026-11-30 · r.md');
  });

  it('with a blank line before the body', () => {
    keys(RIGHT);
    const plain = board.splitPane(60, 10).map(l => l.replace(/\x1b\[\d+m/g, '').trimEnd());
    expect(plain.slice(2, 4)).toEqual(['', ' (no description)']);
  });

  it('cut to the width, not wrapped', () => {
    keys(RIGHT);
    const plain = board.splitPane(12, 10).map(l => l.replace(/\x1b\[\d+m/g, ''));
    expect(plain[1]).toBe(' R · 2026-1…');
    expect(plain[2]).not.toContain('r.md');
  });
});
